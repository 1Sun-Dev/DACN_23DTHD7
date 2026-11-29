"""
Tuần 4 - Dry-run Fine-tuning Qwen-2.5-3B-Instruct bằng QLoRA (4-bit) + Unsloth.
Tương thích cả Google Colab (GPU T4 15GB) và máy Local CUDA.
"""

import json
import os
from pathlib import Path

import torch
from datasets import load_dataset
from transformers import TrainingArguments
from trl import SFTTrainer
from unsloth import FastLanguageModel, is_bfloat16_supported
from unsloth.chat_templates import get_chat_template

# ==============================================================================
# CẤU HÌNH ĐƯỜNG DẪN & SIÊU THAM SỐ (Dễ dàng đổi giữa Local và Google Drive)
# ==============================================================================
PROJECT_ROOT = Path(__file__).resolve().parent.parent

# Trên Colab/Drive có thể đổi thành: "/content/drive/MyDrive/Website_learnenglish/ai_dataset/train.jsonl"
TRAIN_FILE = os.getenv(
    "AI_TRAIN_FILE",
    str(PROJECT_ROOT / "backend" / "data" / "ai_dataset" / "train.jsonl"),
)
VAL_FILE = os.getenv(
    "AI_VAL_FILE",
    str(PROJECT_ROOT / "backend" / "data" / "ai_dataset" / "val.jsonl"),
)
OUTPUT_DIR = os.getenv(
    "AI_OUTPUT_DIR",
    str(PROJECT_ROOT / "ai_training" / "checkpoints" / "qwen25_3b_dryrun"),
)
METRICS_FILE = os.path.join(OUTPUT_DIR, "dryrun_metrics.json")

BASE_MODEL_NAME = "unsloth/Qwen2.5-3B-Instruct-bnb-4bit"
MAX_SEQ_LENGTH = 1024
LOAD_IN_4BIT = True


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    if not os.path.exists(TRAIN_FILE):
        raise FileNotFoundError(f"Không tìm thấy file train: {TRAIN_FILE}")
    if not os.path.exists(VAL_FILE):
        raise FileNotFoundError(f"Không tìm thấy file val: {VAL_FILE}")

    print("============================================================")
    print("🚀 [Week 4 Dry-Run] Bắt đầu tải Base Model & Tokenizer...")
    print(f"   - Base Model : {BASE_MODEL_NAME}")
    print(f"   - Train File : {TRAIN_FILE}")
    print(f"   - Val File   : {VAL_FILE}")
    print(f"   - Output Dir : {OUTPUT_DIR}")
    print("============================================================")

    # 1. Tải Base Model 4-bit
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=BASE_MODEL_NAME,
        max_seq_length=MAX_SEQ_LENGTH,
        dtype=None,  # Tự động chọn fp16 (T4) hoặc bf16 (Ampere+)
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

    # 4. Cấu hình SFTTrainer & TrainingArguments cho Dry-run
    training_args = TrainingArguments(
        output_dir=OUTPUT_DIR,
        per_device_train_batch_size=2,
        per_device_eval_batch_size=2,
        gradient_accumulation_steps=4,
        warmup_steps=5,
        max_steps=60,
        learning_rate=2e-4,
        fp16=not is_bfloat16_supported(),
        bf16=is_bfloat16_supported(),
        logging_steps=5,
        eval_strategy="steps",
        eval_steps=20,
        save_strategy="no",
        optim="adamw_8bit",
        weight_decay=0.01,
        lr_scheduler_type="linear",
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

    gpu_stats = torch.cuda.get_device_properties(0) if torch.cuda.is_available() else None
    if gpu_stats:
        print(f"🖥️ GPU: {gpu_stats.name} | VRAM: {round(gpu_stats.total_memory / 1024**3, 2)} GB")

    print("⏳ Đang chạy Dry-run Fine-tuning (max_steps=60)...")
    trainer.train()

    # Lưu log thống kê quá trình train
    with open(METRICS_FILE, "w", encoding="utf-8") as f:
        json.dump(trainer.state.log_history, f, ensure_ascii=False, indent=2)
    print(f"📈 Đã lưu metrics tại: {METRICS_FILE}")

    # 5. Lưu LoRA Checkpoint nháp
    model.save_pretrained(OUTPUT_DIR)
    tokenizer.save_pretrained(OUTPUT_DIR)
    print(f"✅ Đã lưu LoRA Checkpoint nháp tại: {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
