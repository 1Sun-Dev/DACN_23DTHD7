"""
Tuần 5 - Huấn luyện chính thức (Full Fine-tuning) Qwen-2.5-3B-Instruct bằng QLoRA (4-bit) + Unsloth,
vẽ biểu đồ Loss (300 DPI), lưu LoRA tốt nhất và xuất mô hình sang định dạng GGUF (Q4_K_M).
"""

import json
import os
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import torch
from datasets import load_dataset
from transformers import TrainingArguments
from trl import SFTTrainer
from unsloth import FastLanguageModel, is_bfloat16_supported
from unsloth.chat_templates import get_chat_template

# ==============================================================================
# CẤU HÌNH ĐƯỜNG DẪN & SIÊU THAM SỐ
# ==============================================================================
PROJECT_ROOT = Path(__file__).resolve().parent.parent
AI_TRAINING_DIR = Path(__file__).resolve().parent
OUTPUTS_ROOT = Path(os.getenv("AI_OUTPUTS_ROOT", str(AI_TRAINING_DIR / "outputs")))

TRAIN_FILE = os.getenv(
    "AI_TRAIN_FILE",
    str(PROJECT_ROOT / "backend" / "data" / "ai_dataset" / "train.jsonl"),
)
VAL_FILE = os.getenv(
    "AI_VAL_FILE",
    str(PROJECT_ROOT / "backend" / "data" / "ai_dataset" / "val.jsonl"),
)

CHECKPOINTS_DIR = str(OUTPUTS_ROOT / "qwen25_3b_checkpoints")
BEST_LORA_DIR = str(OUTPUTS_ROOT / "qwen25_3b_lora_best")
GGUF_DIR = str(OUTPUTS_ROOT / "gguf_model")
METRICS_FILE = str(OUTPUTS_ROOT / "full_train_metrics.json")
PLOT_FILE = str(OUTPUTS_ROOT / "training_loss_curve.png")

BASE_MODEL_NAME = "unsloth/Qwen2.5-3B-Instruct-bnb-4bit"
MAX_SEQ_LENGTH = 1024
LOAD_IN_4BIT = True
EPOCHS = int(os.getenv("EPOCHS", "3"))


def plot_loss_curve(log_history, output_path: str):
    """Vẽ biểu đồ Training Loss và Validation Loss theo step (300 DPI)."""
    train_steps, train_losses = [], []
    eval_steps, eval_losses = [], []

    for entry in log_history:
        step = entry.get("step")
        if step is None:
            continue
        if "loss" in entry:
            train_steps.append(step)
            train_losses.append(entry["loss"])
        if "eval_loss" in entry:
            eval_steps.append(step)
            eval_losses.append(entry["eval_loss"])

    plt.figure(figsize=(9, 5.5))
    if train_steps:
        plt.plot(
            train_steps,
            train_losses,
            label="Training Loss",
            color="#2563eb",
            linewidth=2,
            marker="o",
            markersize=4,
        )
    if eval_steps:
        plt.plot(
            eval_steps,
            eval_losses,
            label="Validation Loss",
            color="#dc2626",
            linewidth=2,
            marker="s",
            markersize=5,
        )

    plt.title("Qwen-2.5-3B-Instruct QLoRA Training & Validation Loss", fontsize=13, fontweight="bold")
    plt.xlabel("Training Steps", fontsize=11)
    plt.ylabel("Loss", fontsize=11)
    plt.grid(True, linestyle="--", alpha=0.4)
    plt.legend(fontsize=10)
    plt.tight_layout()
    plt.savefig(output_path, dpi=300)
    plt.close()
    print(f"📊 Đã lưu biểu đồ Loss (300 DPI) tại: {output_path}")


def main():
    os.makedirs(OUTPUTS_ROOT, exist_ok=True)
    os.makedirs(CHECKPOINTS_DIR, exist_ok=True)
    os.makedirs(BEST_LORA_DIR, exist_ok=True)
    os.makedirs(GGUF_DIR, exist_ok=True)

    if not os.path.exists(TRAIN_FILE):
        raise FileNotFoundError(f"Không tìm thấy file train: {TRAIN_FILE}")
    if not os.path.exists(VAL_FILE):
        raise FileNotFoundError(f"Không tìm thấy file val: {VAL_FILE}")

    print("============================================================")
    print("🚀 [Week 5 Full Training] Bắt đầu huấn luyện Qwen-2.5-3B-Instruct")
    print(f"   - Train File : {TRAIN_FILE}")
    print(f"   - Val File   : {VAL_FILE}")
    print(f"   - Epochs     : {EPOCHS}")
    print(f"   - Best LoRA  : {BEST_LORA_DIR}")
    print(f"   - GGUF Dir   : {GGUF_DIR}")
    print("============================================================")

    # 1. Tải Base Model 4-bit
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=BASE_MODEL_NAME,
        max_seq_length=MAX_SEQ_LENGTH,
        dtype=None,
        load_in_4bit=LOAD_IN_4BIT,
    )

    # 2. Gắn LoRA Adapter
    model = FastLanguageModel.get_peft_model(
        model,
        r=16,
        target_modules=[
            "q_proj",
            "k_proj",
            "v_proj",
            "o_proj",
            "gate_proj",
            "up_proj",
            "down_proj",
        ],
        lora_alpha=32,
        lora_dropout=0,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=3407,
        use_rslora=False,
        loftq_config=None,
    )

    # 3. Nạp dataset & áp dụng Chat Template Qwen-2.5
    tokenizer = get_chat_template(tokenizer, chat_template="qwen-2.5")
    dataset = load_dataset(
        "json",
        data_files={"train": TRAIN_FILE, "validation": VAL_FILE},
    )

    def formatting_prompts_func(examples):
        texts = []
        for instruction, user_input, output in zip(
            examples["instruction"], examples["input"], examples["output"]
        ):
            messages = [
                {"role": "system", "content": instruction},
                {"role": "user", "content": user_input},
                {"role": "assistant", "content": output},
            ]
            text = tokenizer.apply_chat_template(
                messages, tokenize=False, add_generation_prompt=False
            )
            texts.append(text)
        return {"text": texts}

    train_dataset = dataset["train"].map(formatting_prompts_func, batched=True)
    val_dataset = dataset["validation"].map(formatting_prompts_func, batched=True)

    print(f"📊 Số mẫu Train: {len(train_dataset)} | Số mẫu Validation: {len(val_dataset)}")

    # 4. Cấu hình SFTTrainer & TrainingArguments chính thức
    training_args = TrainingArguments(
        output_dir=CHECKPOINTS_DIR,
        num_train_epochs=EPOCHS,
        per_device_train_batch_size=2,
        per_device_eval_batch_size=2,
        gradient_accumulation_steps=4,
        warmup_ratio=0.05,
        learning_rate=2e-4,
        lr_scheduler_type="cosine",
        optim="adamw_8bit",
        weight_decay=0.01,
        fp16=not is_bfloat16_supported(),
        bf16=is_bfloat16_supported(),
        logging_steps=5,
        eval_strategy="epoch",
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="eval_loss",
        greater_is_better=False,
        save_total_limit=2,
        seed=3407,
        report_to="none",
    )

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=train_dataset,
        eval_dataset=val_dataset,
        dataset_text_field="text",
        max_seq_length=MAX_SEQ_LENGTH,
        dataset_num_proc=2,
        packing=False,
        args=training_args,
    )

    if torch.cuda.is_available():
        gpu_stats = torch.cuda.get_device_properties(0)
        print(f"🖥️ GPU: {gpu_stats.name} | VRAM: {round(gpu_stats.total_memory / 1024**3, 2)} GB")

    print("⏳ Đang chạy Full Fine-tuning...")
    trainer.train()

    # 5. Lưu metrics & vẽ biểu đồ Loss
    with open(METRICS_FILE, "w", encoding="utf-8") as f:
        json.dump(trainer.state.log_history, f, ensure_ascii=False, indent=2)
    print(f"📈 Đã lưu log metrics tại: {METRICS_FILE}")

    plot_loss_curve(trainer.state.log_history, PLOT_FILE)

    # 6. Lưu LoRA Adapter tốt nhất
    model.save_pretrained(BEST_LORA_DIR)
    tokenizer.save_pretrained(BEST_LORA_DIR)
    print(f"✅ Đã lưu LoRA Adapter tốt nhất tại: {BEST_LORA_DIR}")

    # 7. Xuất mô hình hợp nhất sang định dạng GGUF (Q4_K_M)
    print("📦 Đang merge LoRA & xuất GGUF (q4_k_m)...")
    model.save_pretrained_gguf(
        GGUF_DIR,
        tokenizer,
        quantization_method="q4_k_m",
    )
    print(f"🎉 Hoàn tất xuất mô hình GGUF tại: {GGUF_DIR}")


if __name__ == "__main__":
    main()
