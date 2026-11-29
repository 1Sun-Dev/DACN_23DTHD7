"""
Tuần 5 - Đánh giá định lượng trên tập test.jsonl:
So sánh trực tiếp Base Model (unsloth/Qwen2.5-3B-Instruct-bnb-4bit) vs Fine-tuned Model (outputs/qwen25_3b_lora_best).
"""

import gc
import json
import os
import time
from pathlib import Path

import torch
from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template

# ==============================================================================
# CẤU HÌNH ĐƯỜNG DẪN
# ==============================================================================
PROJECT_ROOT = Path(__file__).resolve().parent.parent
AI_TRAINING_DIR = Path(__file__).resolve().parent
OUTPUTS_ROOT = Path(os.getenv("AI_OUTPUTS_ROOT", str(AI_TRAINING_DIR / "outputs")))

TEST_FILE = os.getenv(
    "AI_TEST_FILE",
    str(PROJECT_ROOT / "backend" / "data" / "ai_dataset" / "test.jsonl"),
)
SCHEMA_FILE = os.getenv(
    "AI_SCHEMA_FILE",
    str(PROJECT_ROOT / "backend" / "src" / "schemas" / "aiQuestionSchema.json"),
)
BASE_MODEL_NAME = "unsloth/Qwen2.5-3B-Instruct-bnb-4bit"
FINETUNED_LORA_DIR = os.getenv(
    "AI_BEST_LORA_DIR",
    str(OUTPUTS_ROOT / "qwen25_3b_lora_best"),
)

REPORT_JSON_FILE = str(OUTPUTS_ROOT / "evaluation_report.json")
REPORT_MD_FILE = str(OUTPUTS_ROOT / "evaluation_report.md")
MAX_SEQ_LENGTH = 1024


def load_test_cases(test_file: str):
    if not os.path.exists(test_file):
        raise FileNotFoundError(f"Không tìm thấy file test: {test_file}")

    cases = []
    with open(test_file, "r", encoding="utf-8") as f:
        for line in f:
            trimmed = line.strip()
            if trimmed:
                cases.append(json.loads(trimmed))
    return cases


def check_schema_compliance(data: dict, schema: dict) -> bool:
    if not isinstance(data, dict):
        return False

    try:
        import jsonschema

        jsonschema.validate(instance=data, schema=schema)
        return True
    except ImportError:
        pass
    except Exception:
        return False

    required = schema.get("required", [])
    if any(k not in data for k in required):
        return False

    for field in ["question_text", "topic", "explanation_vi"]:
        if not isinstance(data.get(field), str) or not data[field].strip():
            return False

    if data.get("toeic_part") not in schema["properties"]["toeic_part"]["enum"]:
        return False
    if data.get("cefr_level") not in schema["properties"]["cefr_level"]["enum"]:
        return False
    if data.get("correct_answer") not in schema["properties"]["correct_answer"]["enum"]:
        return False

    options = data.get("options")
    if not isinstance(options, dict):
        return False
    return all(isinstance(options.get(k), str) and options[k].strip() for k in ["A", "B", "C", "D"])


def check_option_quality(data: dict) -> bool:
    if not isinstance(data, dict):
        return False
    options = data.get("options")
    if not isinstance(options, dict):
        return False

    values = []
    for k in ["A", "B", "C", "D"]:
        val = options.get(k)
        if not isinstance(val, str) or not val.strip():
            return False
        values.append(val.strip().lower())

    return len(set(values)) == 4


def check_vietnamese_explanation(data: dict) -> bool:
    if not isinstance(data, dict):
        return False
    exp = data.get("explanation_vi")
    return isinstance(exp, str) and len(exp.strip()) >= 20


def evaluate_single_model(model_name_or_path: str, label: str, test_cases: list, schema: dict):
    print(f"\n============================================================")
    print(f"🔍 Đang đánh giá: {label}")
    print(f"   Model: {model_name_or_path}")
    print(f"============================================================")

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=model_name_or_path,
        max_seq_length=MAX_SEQ_LENGTH,
        dtype=None,
        load_in_4bit=True,
    )
    tokenizer = get_chat_template(tokenizer, chat_template="qwen-2.5")
    FastLanguageModel.for_inference(model)

    total = len(test_cases)
    json_parse_ok = 0
    schema_ok = 0
    option_quality_ok = 0
    explanation_ok = 0
    total_latency = 0.0
    samples = []

    for idx, item in enumerate(test_cases, start=1):
        messages = [
            {"role": "system", "content": item["instruction"]},
            {"role": "user", "content": item["input"]},
        ]
        inputs = tokenizer.apply_chat_template(
            messages,
            tokenize=True,
            add_generation_prompt=True,
            return_tensors="pt",
        ).to(model.device)

        t0 = time.perf_counter()
        outputs = model.generate(
            input_ids=inputs,
            max_new_tokens=512,
            temperature=0.3,
            do_sample=True,
            use_cache=True,
        )
        elapsed = time.perf_counter() - t0
        total_latency += elapsed

        raw_output = tokenizer.decode(
            outputs[0][inputs.shape[-1] :], skip_special_tokens=True
        ).strip()

        parsed = None
        is_json_valid = False
        try:
            parsed = json.loads(raw_output)
            is_json_valid = True
            json_parse_ok += 1
        except json.JSONDecodeError:
            is_json_valid = False

        is_schema_valid = check_schema_compliance(parsed, schema) if is_json_valid else False
        is_options_valid = check_option_quality(parsed) if is_json_valid else False
        is_exp_valid = check_vietnamese_explanation(parsed) if is_json_valid else False

        if is_schema_valid:
            schema_ok += 1
        if is_options_valid:
            option_quality_ok += 1
        if is_exp_valid:
            explanation_ok += 1

        print(
            f"  [{idx}/{total}] {elapsed:.2f}s | JSON={is_json_valid} | "
            f"Schema={is_schema_valid} | Options={is_options_valid} | Exp={is_exp_valid}"
        )

        samples.append(
            {
                "index": idx,
                "input": item["input"],
                "latency_sec": round(elapsed, 3),
                "json_parse_ok": is_json_valid,
                "schema_compliance_ok": is_schema_valid,
                "option_quality_ok": is_options_valid,
                "explanation_ok": is_exp_valid,
                "parsed_output": parsed,
                "raw_output": raw_output if not is_json_valid else None,
            }
        )

    # Giải phóng VRAM trước khi nạp model tiếp theo
    del model, tokenizer
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    metrics = {
        "model_label": label,
        "model_path": model_name_or_path,
        "total_samples": total,
        "json_parse_rate_pct": round((json_parse_ok / total) * 100, 2) if total else 0.0,
        "schema_compliance_rate_pct": round((schema_ok / total) * 100, 2) if total else 0.0,
        "option_quality_rate_pct": round((option_quality_ok / total) * 100, 2) if total else 0.0,
        "vietnamese_explanation_rate_pct": round((explanation_ok / total) * 100, 2) if total else 0.0,
        "average_latency_sec": round(total_latency / total, 2) if total else 0.0,
    }

    return {"metrics": metrics, "samples": samples}


def build_markdown_report(base_m: dict, ft_m: dict) -> str:
    def delta(ft_val, base_val, suffix="%", invert=False):
        diff = round(ft_val - base_val, 2)
        sign = "+" if diff > 0 else ""
        return f"{sign}{diff}{suffix}"

    lines = [
        "# Báo cáo Đánh giá Định lượng: Base Model vs Fine-tuned Model",
        "",
        f"- **Số lượng mẫu kiểm thử (`test.jsonl`):** {base_m['total_samples']}",
        f"- **Base Model:** `{base_m['model_path']}`",
        f"- **Fine-tuned Model:** `{ft_m['model_path']}`",
        "",
        "| Tiêu chí đánh giá | Base Model | Fine-tuned Model | Chênh lệch |",
        "| :--- | :---: | :---: | :---: |",
        f"| **JSON Parse Rate (%)** | {base_m['json_parse_rate_pct']}% | {ft_m['json_parse_rate_pct']}% | {delta(ft_m['json_parse_rate_pct'], base_m['json_parse_rate_pct'])} |",
        f"| **Schema Compliance Rate (%)** | {base_m['schema_compliance_rate_pct']}% | {ft_m['schema_compliance_rate_pct']}% | {delta(ft_m['schema_compliance_rate_pct'], base_m['schema_compliance_rate_pct'])} |",
        f"| **Option Quality Rate (%)** | {base_m['option_quality_rate_pct']}% | {ft_m['option_quality_rate_pct']}% | {delta(ft_m['option_quality_rate_pct'], base_m['option_quality_rate_pct'])} |",
        f"| **Vietnamese Explanation Rate (%)** | {base_m['vietnamese_explanation_rate_pct']}% | {ft_m['vietnamese_explanation_rate_pct']}% | {delta(ft_m['vietnamese_explanation_rate_pct'], base_m['vietnamese_explanation_rate_pct'])} |",
        f"| **Average Latency (giây/câu)** | {base_m['average_latency_sec']}s | {ft_m['average_latency_sec']}s | {delta(ft_m['average_latency_sec'], base_m['average_latency_sec'], suffix='s')} |",
        "",
    ]
    return "\n".join(lines)


def main():
    os.makedirs(OUTPUTS_ROOT, exist_ok=True)

    if not os.path.exists(SCHEMA_FILE):
        raise FileNotFoundError(f"Không tìm thấy schema: {SCHEMA_FILE}")
    if not os.path.exists(FINETUNED_LORA_DIR):
        raise FileNotFoundError(f"Không tìm thấy LoRA đã train: {FINETUNED_LORA_DIR}")

    with open(SCHEMA_FILE, "r", encoding="utf-8") as f:
        schema = json.load(f)

    test_cases = load_test_cases(TEST_FILE)
    if not test_cases:
        raise ValueError("File test.jsonl rỗng, không có dữ liệu để đánh giá.")

    base_result = evaluate_single_model(BASE_MODEL_NAME, "Base Model (Qwen-2.5-3B-Instruct)", test_cases, schema)
    ft_result = evaluate_single_model(FINETUNED_LORA_DIR, "Fine-tuned Model (QLoRA)", test_cases, schema)

    report_payload = {
        "base_model": base_result,
        "finetuned_model": ft_result,
    }
    with open(REPORT_JSON_FILE, "w", encoding="utf-8") as f:
        json.dump(report_payload, f, ensure_ascii=False, indent=2)

    md_content = build_markdown_report(base_result["metrics"], ft_result["metrics"])
    with open(REPORT_MD_FILE, "w", encoding="utf-8") as f:
        f.write(md_content)

    print("\n" + md_content)
    print(f"💾 Đã xuất báo cáo JSON tại: {REPORT_JSON_FILE}")
    print(f"💾 Đã xuất báo cáo Markdown tại: {REPORT_MD_FILE}")


if __name__ == "__main__":
    main()
