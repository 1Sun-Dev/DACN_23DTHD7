"""
Tuần 4 - Kiểm thử suy luận (Inference) từ LoRA Checkpoint vừa train nháp
và đối chiếu đầu ra JSON với backend/src/schemas/aiQuestionSchema.json.
"""

import json
import os
import re
import time
from pathlib import Path

from unsloth import FastLanguageModel
from unsloth.chat_templates import get_chat_template

# ==============================================================================
# CẤU HÌNH ĐƯỜNG DẪN
# ==============================================================================
PROJECT_ROOT = Path(__file__).resolve().parent.parent

CHECKPOINT_DIR = os.getenv(
    "AI_OUTPUT_DIR",
    str(PROJECT_ROOT / "ai_training" / "checkpoints" / "qwen25_3b_dryrun"),
)
SCHEMA_FILE = os.getenv(
    "AI_SCHEMA_FILE",
    str(PROJECT_ROOT / "backend" / "src" / "schemas" / "aiQuestionSchema.json"),
)

MAX_SEQ_LENGTH = 1024
SYSTEM_INSTRUCTION = (
    "Bạn là hệ thống AI chuyên biên soạn câu hỏi trắc nghiệm tiếng Anh. "
    "Hãy tạo 1 câu hỏi theo yêu cầu và chỉ trả về duy nhất định dạng JSON hợp lệ."
)

TEST_PROMPTS = [
    {
        "name": "TOEIC Part 5 - Thì động từ (Verb Tenses)",
        "input": "Dạng bài: Trắc nghiệm điền vào chỗ trống (Part5) | Chủ đề: Thì động từ (Verb Tenses) | Trình độ: B1",
    },
    {
        "name": "TOEIC Part 5 - Câu bị động (Passive Voice)",
        "input": "Dạng bài: Trắc nghiệm điền vào chỗ trống (Part5) | Chủ đề: Câu bị động (Passive Voice) | Trình độ: B1",
    },
    {
        "name": "TOEIC Part 5 - Từ loại (Word Form)",
        "input": "Dạng bài: Trắc nghiệm điền vào chỗ trống (Part5) | Chủ đề: Từ loại (Word Form) | Trình độ: B2",
    },
]


def extract_json_object(raw_text: str):
    """Trích xuất khối JSON hợp lệ đầu tiên từ văn bản mô hình sinh ra."""
    cleaned = raw_text.strip()
    # Loại bỏ markdown code fence nếu mô hình tự thêm
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    try:
        return json.loads(cleaned), None
    except json.JSONDecodeError:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if match:
            try:
                return json.loads(match.group(0)), None
            except json.JSONDecodeError as e:
                return None, f"Lỗi parse JSON: {e}"
        return None, "Không tìm thấy cấu trúc JSON hợp lệ trong đầu ra"


def validate_against_schema(data: dict, schema: dict):
    """Kiểm tra JSON sinh ra khớp với các trường bắt buộc & enum trong aiQuestionSchema.json."""
    errors = []

    if not isinstance(data, dict):
        return ["Đầu ra không phải JSON object"]

    # Thử dùng thư viện jsonschema nếu có
    try:
        import jsonschema

        jsonschema.validate(instance=data, schema=schema)
        return []
    except ImportError:
        pass
    except jsonschema.ValidationError as e:
        errors.append(f"Schema validation error: {e.message}")
        return errors

    # Fallback kiểm tra thủ công theo aiQuestionSchema.json
    required_fields = schema.get("required", [])
    for field in required_fields:
        if field not in data:
            errors.append(f"Thiếu trường bắt buộc: {field}")

    for str_field in ["question_text", "topic", "explanation_vi"]:
        val = data.get(str_field)
        if not isinstance(val, str) or not val.strip():
            errors.append(f"Trường '{str_field}' phải là chuỗi khác rỗng")

    valid_parts = schema["properties"]["toeic_part"]["enum"]
    if data.get("toeic_part") not in valid_parts:
        errors.append(f"toeic_part không hợp lệ: {data.get('toeic_part')}")

    valid_levels = schema["properties"]["cefr_level"]["enum"]
    if data.get("cefr_level") not in valid_levels:
        errors.append(f"cefr_level không hợp lệ: {data.get('cefr_level')}")

    valid_answers = schema["properties"]["correct_answer"]["enum"]
    if data.get("correct_answer") not in valid_answers:
        errors.append(f"correct_answer không hợp lệ: {data.get('correct_answer')}")

    options = data.get("options")
    if not isinstance(options, dict):
        errors.append("Trường 'options' phải là object")
    else:
        for key in ["A", "B", "C", "D"]:
            if not isinstance(options.get(key), str) or not options.get(key).strip():
                errors.append(f"Thiếu hoặc rỗng phương án options.{key}")

    return errors


def main():
    if not os.path.exists(CHECKPOINT_DIR):
        raise FileNotFoundError(f"Không tìm thấy LoRA checkpoint tại: {CHECKPOINT_DIR}")
    if not os.path.exists(SCHEMA_FILE):
        raise FileNotFoundError(f"Không tìm thấy file schema: {SCHEMA_FILE}")

    with open(SCHEMA_FILE, "r", encoding="utf-8") as f:
        schema = json.load(f)

    print("============================================================")
    print(f"🔄 Đang nạp LoRA Checkpoint từ: {CHECKPOINT_DIR}")
    print("============================================================")

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=CHECKPOINT_DIR,
        max_seq_length=MAX_SEQ_LENGTH,
        dtype=None,
        load_in_4bit=True,
    )
    tokenizer = get_chat_template(tokenizer, chat_template="qwen-2.5")
    FastLanguageModel.for_inference(model)

    passed = 0
    total_time = 0.0

    for idx, case in enumerate(TEST_PROMPTS, start=1):
        print(f"\n--- [Test {idx}/{len(TEST_PROMPTS)}] {case['name']} ---")
        messages = [
            {"role": "system", "content": SYSTEM_INSTRUCTION},
            {"role": "user", "content": case["input"]},
        ]
        inputs = tokenizer.apply_chat_template(
            messages,
            tokenize=True,
            add_generation_prompt=True,
            return_tensors="pt",
        ).to(model.device)

        start_t = time.perf_counter()
        outputs = model.generate(
            input_ids=inputs,
            max_new_tokens=512,
            temperature=0.3,
            do_sample=True,
            use_cache=True,
        )
        elapsed = time.perf_counter() - start_t
        total_time += elapsed

        generated_tokens = outputs[0][inputs.shape[-1] :]
        raw_response = tokenizer.decode(generated_tokens, skip_special_tokens=True)

        parsed, parse_err = extract_json_object(raw_response)
        if parse_err:
            print(f"❌ FAIL ({elapsed:.2f}s) - {parse_err}")
            print(f"Raw output:\n{raw_response}")
            continue

        val_errors = validate_against_schema(parsed, schema)
        if val_errors:
            print(f"❌ FAIL ({elapsed:.2f}s) - Lỗi đối chiếu Schema:")
            for err in val_errors:
                print(f"   - {err}")
            print(json.dumps(parsed, ensure_ascii=False, indent=2))
        else:
            passed += 1
            print(f"✅ PASS ({elapsed:.2f}s)")
            print(json.dumps(parsed, ensure_ascii=False, indent=2))

    avg_time = total_time / len(TEST_PROMPTS)
    print("\n============================================================")
    print(f"📊 TỔNG KẾT INFERENCE DRY-RUN: {passed}/{len(TEST_PROMPTS)} PASS")
    print(f"⏱️ Thời gian sinh trung bình: {avg_time:.2f} giây/câu")
    print("============================================================")


if __name__ == "__main__":
    main()
