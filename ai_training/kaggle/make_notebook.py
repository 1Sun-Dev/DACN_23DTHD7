"""
Sinh notebook Kaggle huấn luyện model english-qg.

    python ai_training/kaggle/make_notebook.py

-> ghi backend/kaggle/train_english_qg.ipynb (backend đọc file này, điền __API_BASE__, __RUN_ID__,
   __RUN_TOKEN__, __HF_REPO_ID__ rồi đẩy lên Kaggle). Sửa notebook ở đây rồi chạy lại script,
   không sửa trực tiếp file .ipynb.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "backend", "kaggle", "train_english_qg.ipynb")
CELLS = []


def md(s):
    CELLS.append(("markdown", s.strip("\n")))


def code(s):
    CELLS.append(("code", s.strip("\n")))


# =====================================================================
md(r"""
# vibeEnglish – Huấn luyện model `english-qg` (TOEIC Part 5) trên Kaggle

**Luồng web ↔ AI**
1. Web (trang Admin → *Huấn luyện AI*) tạo một lượt train và token riêng → đẩy notebook này lên Kaggle và chạy.
2. Notebook gọi `GET {API_BASE}/api/ai-training/runs/{RUN_ID}/dataset` → nhận **các câu Part 5 đã duyệt trong DB** (câu người soạn + câu AI đã duyệt).
3. Đọc thêm bộ **Kaggle `tientd95/toeic-test`** (3.625 câu Part 5 có đáp án). Bộ này không có lời giải → teacher `Qwen2.5-7B` viết giải thích tiếng Việt **dựa trên đáp án có sẵn**; câu nào teacher làm lại ra khác đáp án (đáp án sai / có 2 đáp án đúng) thì bị loại.
4. Train QLoRA `Qwen2.5-3B-Instruct` → đánh giá → xuất GGUF `Q4_K_M` → đẩy lên Hugging Face (private).
5. Suốt quá trình notebook báo tiến độ về `PATCH /api/ai-training/runs/{RUN_ID}/status`; xong thì gửi **chỉ số đánh giá + link model** về web. Trên máy chạy Ollama: `npm run ai:install-model`.

**Thiết lập 1 lần trên Kaggle**
- Tài khoản đã xác minh số điện thoại (để bật Internet + GPU).
- *Add-ons → Secrets*: thêm `HF_TOKEN` (token Hugging Face quyền **write**) và bật cho notebook này. Không có thì model không được đẩy lên HF – tải tay file `.gguf` ở tab *Output*.

**Chạy thủ công** (khi web chưa cấu hình Kaggle API): trên web chọn *Tạo lượt train thủ công* → dán 4 giá trị vào ô cấu hình bên dưới → Accelerator **GPU T4 x2**, Internet **On**, *Add Input* dataset `tientd95/toeic-test` → *Save Version → Save & Run All*.
""")

md("## 0. Cấu hình")
code(r'''
import os
# 4 giá trị do web điền khi đẩy notebook (chế độ thủ công: copy từ trang Admin)
API_BASE = "__API_BASE__"        # vd. https://ten-backend.onrender.com
RUN_ID = "__RUN_ID__"
RUN_TOKEN = "__RUN_TOKEN__"
HF_REPO_ID = "__HF_REPO_ID__"    # để trống = <tài khoản HF>/vibeenglish-english-qg

for _name in ("API_BASE", "RUN_ID", "RUN_TOKEN"):
    if globals()[_name].startswith("__"):
        raise ValueError(f"Chưa điền {_name}. Lấy giá trị ở trang Admin → Huấn luyện AI → Tạo lượt train thủ công.")
if HF_REPO_ID.startswith("__"):
    HF_REPO_ID = ""
API_BASE = API_BASE.rstrip("/")

# Chỉ dùng 1 GPU: model 4-bit + Trainer trên 2 GPU sẽ bị bọc DataParallel và lỗi
os.environ["CUDA_VISIBLE_DEVICES"] = "0"
os.environ["TOKENIZERS_PARALLELISM"] = "false"

TEACHER_MODEL = "Qwen/Qwen2.5-7B-Instruct"   # viết lời giải cho bộ Kaggle + chấm lại đáp án
STUDENT_MODEL = "Qwen/Qwen2.5-3B-Instruct"
USE_EXTERNAL = True          # dùng thêm bộ Kaggle tientd95/toeic-test
EXTERNAL_MAX = None          # giới hạn số câu Kaggle (None = tất cả) – giảm nếu muốn chạy nhanh
RUN_JUDGE_EVAL = True        # nạp lại teacher để chấm câu do model mới sinh

NUM_EPOCHS = 3
LEARNING_RATE = 1e-4
BATCH_SIZE, GRAD_ACCUM = 4, 4          # effective batch = 16
MAX_LEN = 768
LORA_R, LORA_ALPHA, LORA_DROPOUT = 16, 32, 0.05
EVAL_TEMPERATURE = 0.5
TEACHER_BATCH = 24
SEED = 42

WORK = "/kaggle/working"
TMP = "/tmp/vibe"
for _d in (WORK, TMP, f"{WORK}/data"):
    os.makedirs(_d, exist_ok=True)
GGUF_NAME = "qwen2.5-3b-english-qg.Q4_K_M.gguf"
ADAPTER_DIR = f"{WORK}/lora_adapter"

# PHẢI trùng từng chữ với Modelfile (SYSTEM) và prompt backend (aiQuestionService.js)
INSTRUCTION = ("Bạn là hệ thống AI chuyên biên soạn câu hỏi trắc nghiệm tiếng Anh. "
               "Hãy tạo 1 câu hỏi theo yêu cầu và chỉ trả về duy nhất định dạng JSON hợp lệ.")

def make_input(topic, level):
    return f"Dạng bài: Trắc nghiệm điền vào chỗ trống (Part5) | Chủ đề: {topic} | Trình độ: {level}"
''')

code(r'''
!pip install -q -U bitsandbytes peft accelerate
import json, glob, re, random, collections, math, time, gc, zlib
import numpy as np, pandas as pd, requests, torch, transformers, peft
random.seed(SEED); np.random.seed(SEED)
print("transformers", transformers.__version__, "| peft", peft.__version__, "| torch", torch.__version__)
print("GPU:", torch.cuda.get_device_name(0) if torch.cuda.is_available() else "KHÔNG CÓ GPU – bật Accelerator")

# ---------- Giao tiếp với web ----------
def api(method, path, **kw):
    url = f"{API_BASE}/api/ai-training/runs/{RUN_ID}{path}"
    last = None
    for attempt in range(4):          # Render free có thể đang ngủ -> thử lại
        try:
            r = requests.request(method, url, headers={"Authorization": f"Bearer {RUN_TOKEN}"}, timeout=120, **kw)
            if r.status_code >= 500:
                raise RuntimeError(f"{r.status_code}: {r.text[:300]}")
            if r.status_code >= 400:
                raise PermissionError(f"API web từ chối ({r.status_code}): {r.text[:300]}")
            return r.json()["data"]
        except PermissionError:
            raise
        except Exception as e:
            last = e; time.sleep(10 * (attempt + 1))
    raise RuntimeError(f"Không gọi được API web {url}: {last}")

def report(stage, message="", status="running", **extra):
    print(f"[{status}/{stage}] {message}", flush=True)
    try:
        api("PATCH", "/status", json={"status": status, "stage": stage, "message": message, **extra})
    except Exception as e:
        print("  ⚠️ Không báo được trạng thái về web:", e)

# Cell nào lỗi -> báo 'failed' về web (vẫn in traceback như bình thường)
def _on_error(shell, etype, evalue, tb, tb_offset=None):
    report("error", f"{etype.__name__}: {evalue}"[:4000], status="failed")
    shell.showtraceback((etype, evalue, tb), tb_offset=tb_offset)
get_ipython().set_custom_exc((Exception,), _on_error)

def read_jsonl(p):
    with open(p, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]

def write_jsonl(p, rows):
    with open(p, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

report("start", f"Notebook bắt đầu trên {torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU'}")

# Dừng sớm nếu Kaggle không cấp GPU / Internet (lỗi này sẽ được báo về web)
if not torch.cuda.is_available():
    raise RuntimeError("Notebook đang chạy KHÔNG có GPU (Accelerator = None). Kiểm tra: tài khoản Kaggle đã xác minh "
                       "số điện thoại, còn quota GPU trong tuần, và notebook Settings → Accelerator = GPU T4 x2.")
try:
    requests.get("https://huggingface.co", timeout=15)
except Exception:
    raise RuntimeError("Notebook không có Internet. Bật Settings → Internet = On (cần tài khoản đã xác minh số điện thoại).")
''')

# =====================================================================
md("## 1. Lấy dữ liệu đã duyệt từ web")
code(r'''
payload = api("GET", "/dataset")
TOPICS, LEVELS = payload["topics"], payload["levels"]
db_records = payload["records"]
print(json.dumps(payload["stats"], ensure_ascii=False, indent=1))
write_jsonl(f"{WORK}/data/db_records.jsonl", db_records)
report("fetch_data", f"Nhận {len(db_records)} câu đã duyệt từ web")
''')

# =====================================================================
md("## 2. Luật dùng chung (port từ `backend/src/utils/aiTrainingDataset.js` và `aiQuestionValidator.js`)")
code(r'''
KEYS = ["A", "B", "C", "D"]
BLANK = "_______"
REQUIRED = ["question_text", "toeic_part", "cefr_level", "topic", "options", "correct_answer", "explanation_vi"]
CJK_RE = re.compile(r"[一-鿿぀-ヿ가-힯]")
VI_RE = re.compile(r"[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]", re.I)
LETTER_REF_RE = re.compile(r"\b(đáp án|phương án|lựa chọn|câu)\s*\(?[A-D]\)?(?![a-zà-ỹ])|\([A-D]\)", re.I)
BLANK_RE = re.compile(r"_{3,}")

def norm(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()

def normalize_blank(q):
    q = norm(q)
    q = re.sub(r"\(\s*[_.\-…]{2,}\s*\)", BLANK, q)
    return re.sub(r"_{2,}|-{4,}|\.{4,}|…{2,}", BLANK, q)

def lower_opt(s):
    return re.sub(r"[.,;:!?]+$", "", norm(s).lower())

PREPOSITIONS = set("""in on at by for from with within during despite throughout among between into onto toward towards
until since without about above below across along beyond regarding concerning except unlike like via per upon through
after before behind beside besides under over around near of to off as against beneath past inside outside""".split()) | {
    "out of", "prior to", "due to", "because of", "in spite of", "instead of", "according to", "as of", "in addition to",
    "on behalf of", "as well as", "aside from", "apart from", "next to", "ahead of", "in front of", "together with",
    "owing to", "thanks to"}
CONJUNCTIONS = set("""although though because since unless whereas while if once whether until before after when whenever
but and or so yet nor however therefore moreover otherwise nevertheless consequently furthermore meanwhile instead also as
thus hence besides either neither both whereby""".split()) | {
    "so that", "as soon as", "even though", "even if", "provided that", "providing that", "as long as", "in order that",
    "as if", "now that", "in case", "only if", "not only", "rather than", "so as to", "in order to"}
PRONOUNS = set("""i me my mine myself you your yours yourself yourselves he him his himself she her hers herself it its itself
we us our ours ourselves they them their theirs themselves one oneself someone anyone everyone somebody anybody everybody
nobody those these""".split()) | {"each other", "one another", "no one"}
RELATIVES = set("who whom whose which that where when what whoever whichever whatever why whomever wherever how".split())
MODALS = set("must should may might can could would will shall".split()) | {
    "ought to", "have to", "has to", "had to", "need to", "needs to", "be able to", "had better"}
QUANTIFIERS = set("each every all few little much many several any some both either neither most none no another other others enough less fewer more whole entire such".split()) | {
    "a few", "a little", "the other", "a number of", "the number of", "an amount of", "plenty of", "a lot of", "lots of", "a great deal of"}
AUXILIARIES = set("will would shall should can could may might must have has had am is are was were be been being do does did".split())
BE_FORMS = set("am is are was were be been being".split())

def word_stem(w):
    w = re.sub(r"[^a-z]", "", w.lower())
    return w[:4] if len(w) >= 4 else w

def shares_root(opts):
    c = collections.Counter(word_stem(o.split(" ")[-1]) for o in opts if o)
    return bool(c) and c.most_common(1)[0][1] >= 3

def classify_by_options(options):
    opts = [lower_opt(o) for o in options]
    if all(o in RELATIVES for o in opts): return "Mệnh đề quan hệ"
    if all(o in PRONOUNS for o in opts): return "Đại từ"
    if all(o in MODALS for o in opts): return "Động từ khuyết thiếu"
    if all(o in QUANTIFIERS for o in opts) and not all(o in PREPOSITIONS for o in opts): return "Từ hạn định & Lượng từ"
    if all(o in PREPOSITIONS or o in CONJUNCTIONS for o in opts):
        conj_only = sum(1 for o in opts if o in CONJUNCTIONS and o not in PREPOSITIONS)
        return "Liên từ" if conj_only >= 2 else "Giới từ"
    if shares_root(opts):
        toks = [o.split(" ") for o in opts]
        has_passive = any(len(t) >= 2 and t[-2] in BE_FORMS and re.search(r"(ed|en|wn|ne|t)$", t[-1]) for t in toks)
        has_aux = any(len(t) >= 2 and t[0] in AUXILIARIES for t in toks)
        comparative = any(re.match(r"^(more|most|less|least) ", o) for o in opts) or (
            any(o.endswith("est") for o in opts) and any(o.endswith("er") for o in opts))
        gerund_inf = any(re.fullmatch(r"to [a-z]+", o) for o in opts) and any(o.endswith("ing") for o in opts)
        participle = (any(o.endswith("ing") for o in opts) and any(o.endswith("ed") for o in opts)
                      and sum(1 for o in opts if re.search(r"(ing|ed)$", o)) >= 3)
        if comparative: return "So sánh"
        if has_passive and has_aux: return "Thể bị động"
        if has_aux: return "Thì động từ"
        if gerund_inf: return "Danh động từ & Động từ nguyên mẫu"
        if participle: return "Phân từ"
        return "Từ loại"
    return "Từ vựng thương mại"

def estimate_cefr(question, options):
    words = [w for w in BLANK_RE.sub(" ", norm(question)).split(" ") if re.search(r"[a-z]", w, re.I)]
    long_words = sum(1 for w in words if len(re.sub(r"[^a-z]", "", w, flags=re.I)) >= 10 and not w[:1].isupper())
    opt_len = sum(len(norm(o)) for o in options) / max(1, len(options))
    score = len(words) + 2 * long_words + (3 if opt_len >= 9 else 0)
    return "A2" if score <= 13 else "B1" if score <= 19 else "B2" if score <= 27 else "C1"

def main_stem3(opt):
    toks = [re.sub(r"[^a-z]", "", t) for t in str(opt).lower().split()]
    toks = [t for t in toks if t]
    if not toks: return ""
    i = 0
    while i < len(toks) - 1 and toks[i] in AUXILIARIES | {"not", "to"}:
        i += 1
    w = toks[i:][-1]
    return w[:3] if len(w) >= 3 else w

def backend_errors(obj, expected_topic=None):
    """Mô phỏng validateAiQuestion của backend: câu nào không qua thì backend sẽ bắt sinh lại."""
    if not isinstance(obj, dict): return ["không phải JSON object"]
    e = [f"thiếu {k}" for k in REQUIRED if k not in obj]
    if e: return e
    if len(str(obj["question_text"])) < 15: e.append("question_text ngắn")
    if obj["toeic_part"] != "Part5": e.append("toeic_part")
    if str(obj["cefr_level"]).upper() not in {"A1", "A2", "B1", "B2", "C1", "C2"}: e.append("cefr_level")
    if len(str(obj["explanation_vi"])) < 20: e.append("explanation ngắn")
    if str(obj["correct_answer"]).upper() not in KEYS: e.append("correct_answer")
    o = obj["options"]
    if not isinstance(o, dict) or any(not str(o.get(k, "")).strip() for k in KEYS): e.append("options thiếu")
    elif len({str(o[k]).strip().lower() for k in KEYS}) < 4: e.append("options trùng")
    texts = [obj["question_text"], obj["explanation_vi"], obj["topic"]] + (list(o.values()) if isinstance(o, dict) else [])
    if any(CJK_RE.search(str(t)) for t in texts): e.append("CJK")
    t = (expected_topic or "").lower()
    if any(k in t for k in ("thì động từ", "từ loại")) and isinstance(o, dict):
        c = collections.Counter(main_stem3(o.get(k, "")) for k in KEYS)
        if c.most_common(1)[0][1] < 3: e.append("không cùng gốc từ")
    return e

def parse_json(text):
    if isinstance(text, dict): return text
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", str(text).strip())
    try:
        return json.loads(t)
    except Exception:
        m = re.search(r"\{[\s\S]*\}", t)
        if m:
            try: return json.loads(m.group(0))
            except Exception: return None
    return None

# Tự kiểm tra: luật Python phải cho cùng chủ đề với backend trên dữ liệu web gửi về
_agree = sum(classify_by_options(list(r["options"].values())) == r["topic"] for r in db_records)
print(f"Phân loại theo phương án trùng với chủ đề web gửi: {_agree}/{len(db_records)} (web dùng thêm tag study4 nên không cần 100%)")
''')

# =====================================================================
md("## 3. Đọc bộ Kaggle `tientd95/toeic-test` (tự nhận dạng cột)")
code(r'''
Q_KEYS = ["question", "sentence", "question_text", "text", "stem", "content"]
A_KEYS = ["answer", "anwser", "correct", "correct_answer", "answer_key", "label", "key"]
OPT_KEY_SETS = [["1", "2", "3", "4"], ["a", "b", "c", "d"], ["option_a", "option_b", "option_c", "option_d"],
                ["opt1", "opt2", "opt3", "opt4"], ["option1", "option2", "option3", "option4"],
                ["choice1", "choice2", "choice3", "choice4"], ["(a)", "(b)", "(c)", "(d)"]]

def _item_to_external(it):
    d = {str(k).strip().lower(): v for k, v in it.items()}
    q = next((d[k] for k in Q_KEYS if k in d and isinstance(d[k], str)), None)
    opts = None
    if isinstance(d.get("options"), list) and len(d["options"]) == 4:
        opts = d["options"]
    elif isinstance(d.get("options"), dict):
        od = {str(k).strip().lower(): v for k, v in d["options"].items()}
        for ks in OPT_KEY_SETS:
            if all(k in od for k in ks): opts = [od[k] for k in ks]; break
    else:
        for ks in OPT_KEY_SETS:
            if all(k in d for k in ks): opts = [d[k] for k in ks]; break
    ans = next((d[k] for k in A_KEYS if k in d and d[k] not in (None, "")), None)
    if not q or not opts or ans is None: return None
    opts = [re.sub(r"^\(?[A-Da-d1-4][.)]\s+", "", norm(o)) for o in opts]
    a = norm(ans)
    idx = None
    if re.fullmatch(r"\(?[A-Da-d]\)?", a): idx = "abcd".index(a.strip("()").lower())
    elif re.fullmatch(r"[1-4]", a): idx = int(a) - 1
    elif re.fullmatch(r"0", a): idx = 0
    else:
        low = [o.lower() for o in opts]
        a2 = re.sub(r"^\(?[A-Da-d1-4][.)]\s+", "", a).lower()
        idx = low.index(a2) if a2 in low else None
    if idx is None: return None
    return {"question": q, "options": opts, "answer_idx": idx}

def load_external():
    files = [p for p in glob.glob("/kaggle/input/**/*", recursive=True)
             if p.lower().endswith((".json", ".jsonl", ".csv")) and os.path.isfile(p)]
    print("File tìm thấy trong /kaggle/input:", files)
    items, raw_count = [], 0
    for p in files:
        try:
            if p.lower().endswith(".csv"):
                rows = pd.read_csv(p).to_dict("records")
            elif p.lower().endswith(".jsonl"):
                rows = read_jsonl(p)
            else:
                with open(p, encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    lists = [v for v in data.values() if isinstance(v, list)]
                    rows = lists[0] if len(lists) == 1 and not any(isinstance(v, dict) for v in data.values()) else list(data.values())
                else:
                    rows = data
        except Exception as e:
            print("  bỏ qua", p, e); continue
        rows = [r for r in rows if isinstance(r, dict)]
        if rows:
            print(f"  {p}: {len(rows)} dòng, ví dụ khóa: {list(rows[0].keys())[:10]}")
        raw_count += len(rows)
        for r in rows:
            x = _item_to_external(r)
            if x: x["source_file"] = os.path.basename(p); items.append(x)
    print(f"Đọc được {len(items)}/{raw_count} câu có đủ câu hỏi + 4 phương án + đáp án")
    return items

external_raw = load_external() if USE_EXTERNAL else []
if USE_EXTERNAL and not external_raw:
    print("⚠️ Không đọc được bộ Kaggle (chưa Add Input hoặc định dạng lạ) -> chỉ train bằng dữ liệu web")
for x in external_raw[:3]:
    print(x)
''')

code(r'''
from sklearn.feature_extraction.text import TfidfVectorizer

def clean_external(items):
    stats, out, seen = collections.Counter(), [], set()
    for x in items:
        q = normalize_blank(x["question"])
        opts = [norm(o) for o in x["options"]]
        if len(BLANK_RE.findall(q)) != 1: stats["không đúng 1 chỗ trống"] += 1; continue
        if any(not o for o in opts) or len({o.lower() for o in opts}) < 4: stats["phương án thiếu/trùng"] += 1; continue
        if any(len(o.split()) > 6 for o in opts) or len(q) < 15: stats["quá dài/ngắn"] += 1; continue
        if CJK_RE.search(q + " ".join(opts)): stats["CJK"] += 1; continue
        k = re.sub(r"[^a-z0-9]", "", q.lower())
        if k in seen: stats["trùng"] += 1; continue
        seen.add(k)
        out.append({"question": q, "options": opts, "answer_idx": x["answer_idx"]})
    print("Loại:", dict(stats))
    return out

def drop_near_dups(cands, refs, thr=0.9):
    if not cands or not refs: return cands
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit([c["question"] for c in cands] + refs)
    sim = (vec.transform([c["question"] for c in cands]) @ vec.transform(refs).T).max(axis=1).toarray().ravel()
    return [c for c, s in zip(cands, sim) if s < thr]

external = clean_external(external_raw)
external = drop_near_dups(external, [r["question_text"] for r in db_records])
random.Random(SEED).shuffle(external)
if EXTERNAL_MAX: external = external[:EXTERNAL_MAX]
for x in external:
    x["topic"] = classify_by_options(x["options"])
    x["level"] = estimate_cefr(x["question"], x["options"])
print("Bộ Kaggle sau làm sạch & bỏ trùng với DB:", len(external))
print(pd.Series(collections.Counter(x["topic"] for x in external)).sort_values(ascending=False).to_string())
''')

# =====================================================================
md("""## 4. Teacher kiểm tra đáp án và viết lời giải tiếng Việt cho bộ Kaggle

- **Kiểm tra:** teacher làm bài khi *không* thấy đáp án. Khác đáp án của bộ dữ liệu, hoặc thấy có ≥ 2 đáp án đúng → loại.
- **Lời giải:** teacher được cho biết đáp án đúng, chỉ viết giải thích. Lời giải phải là tiếng Việt, nhắc đúng từ đáp án, không dùng chữ cái A–D, không lẫn chữ Hán.
Kết quả lưu dần vào `/kaggle/working`, chạy lại sẽ tiếp tục.""")
code(r'''
from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig

BNB = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True,
                         bnb_4bit_compute_dtype=torch.float16)   # T4 không có bf16

def load_4bit(name):
    tok = AutoTokenizer.from_pretrained(name)
    m = AutoModelForCausalLM.from_pretrained(name, quantization_config=BNB, device_map={"": 0},
                                             torch_dtype=torch.float16, attn_implementation="sdpa")
    m.eval()
    return m, tok

def free_gpu():
    gc.collect(); torch.cuda.empty_cache()

@torch.no_grad()
def chat_generate(model, tok, convs, max_new_tokens=256, temperature=0.0, top_p=0.9, repetition_penalty=1.0,
                  batch_size=16, desc=""):
    prompts = [tok.apply_chat_template(c, tokenize=False, add_generation_prompt=True) for c in convs]
    order = sorted(range(len(prompts)), key=lambda i: -len(prompts[i]))
    out = [None] * len(prompts)
    tok.padding_side = "left"
    t0 = time.time()
    for b in range(0, len(order), batch_size):
        idx = order[b:b + batch_size]
        enc = tok([prompts[i] for i in idx], return_tensors="pt", padding=True, add_special_tokens=False).to(model.device)
        kw = dict(max_new_tokens=max_new_tokens, pad_token_id=tok.pad_token_id, repetition_penalty=repetition_penalty)
        kw.update(dict(do_sample=True, temperature=temperature, top_p=top_p) if temperature > 0
                  else dict(do_sample=False, temperature=None, top_p=None, top_k=None))
        gen = model.generate(**enc, **kw)
        for i, t in zip(idx, tok.batch_decode(gen[:, enc["input_ids"].shape[1]:], skip_special_tokens=True)):
            out[i] = t.strip()
        if desc and (b // batch_size) % 10 == 0:
            print(f"  [{desc}] {min(b + batch_size, len(order))}/{len(order)} ({time.time() - t0:.0f}s)", flush=True)
    return out

def judge_convs(items):
    convs = []
    for it in items:
        opts = "\n".join(f"{k}. {v}" for k, v in zip(KEYS, it["options"]))
        convs.append([{"role": "system", "content": "You are a strict TOEIC examiner."},
                      {"role": "user", "content": f"""TOEIC Part 5. Choose the option that best completes the sentence.

Sentence: {it['question']}
{opts}

Return ONLY JSON: {{"answer": "<A|B|C|D>", "other_options_also_correct": <true|false>}}
"other_options_also_correct" is true if ANY other option would also give a correct, natural sentence."""}])
    return convs

def explain_convs(items):
    convs = []
    for it in items:
        ans = it["options"][it["answer_idx"]]
        wrong = ", ".join(f"'{o}'" for i, o in enumerate(it["options"]) if i != it["answer_idx"])
        convs.append([{"role": "system", "content": "Bạn là giáo viên tiếng Anh luyện thi TOEIC cho người Việt."},
                      {"role": "user", "content": f"""Câu TOEIC Part 5: {it['question']}
Đáp án đúng: '{ans}'. Các lựa chọn sai: {wrong}.

Viết lời giải 1–3 câu bằng tiếng Việt có dấu: nêu dấu hiệu ngữ pháp/nghĩa khiến '{ans}' đúng (có thể dịch nghĩa ngắn) và vì sao các lựa chọn kia sai.
Yêu cầu: gọi lựa chọn bằng chính từ đó, KHÔNG dùng chữ cái A/B/C/D; không dùng chữ Hán; chỉ trả về đoạn giải thích."""}])
    return convs

def run_judge(model, tok, items):
    outs = chat_generate(model, tok, judge_convs(items), max_new_tokens=40, batch_size=TEACHER_BATCH * 2, desc="chấm")
    res = []
    for o, it in zip(outs, items):
        d = parse_json(o) or {}
        a = str(d.get("answer", "")).strip().upper()[:1]
        other = d.get("other_options_also_correct")
        other = other if isinstance(other, bool) else str(other).lower() == "true"
        res.append(a == KEYS[it["answer_idx"]] and not other)
    return res

def explanation_ok(text, answer):
    return (isinstance(text, str) and len(text) >= 30 and VI_RE.search(text) and not CJK_RE.search(text)
            and not LETTER_REF_RE.search(text) and answer.lower() in text.lower())

EXT_DONE = f"{WORK}/external_checked.jsonl"
done = {r["question"]: r for r in read_jsonl(EXT_DONE)} if os.path.exists(EXT_DONE) else {}
todo = [x for x in external if x["question"] not in done]
print(f"Bộ Kaggle: {len(external)} câu | đã xử lý {len(done)} | còn {len(todo)}")

if todo:
    report("teacher", f"Teacher kiểm tra đáp án + viết lời giải cho {len(todo)} câu Kaggle")
    teacher, ttok = load_4bit(TEACHER_MODEL)
    CHUNK = 480
    for c in range(0, len(todo), CHUNK):
        part = todo[c:c + CHUNK]
        ok = run_judge(teacher, ttok, part)
        passed = [it for it, k in zip(part, ok) if k]
        expl = chat_generate(teacher, ttok, explain_convs(passed), max_new_tokens=220, temperature=0.3,
                             repetition_penalty=1.05, batch_size=TEACHER_BATCH, desc="lời giải")
        ex_map = {it["question"]: e for it, e in zip(passed, expl)}
        with open(EXT_DONE, "a", encoding="utf-8") as f:
            for it, k in zip(part, ok):
                e = ex_map.get(it["question"])
                row = {**it, "judge_ok": bool(k), "explanation_vi": norm(e) if e else None}
                row["keep"] = bool(k) and bool(explanation_ok(row["explanation_vi"], it["options"][it["answer_idx"]]))
                done[it["question"]] = row
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
        report("teacher", f"Đã xử lý {min(c + CHUNK, len(todo))}/{len(todo)} câu Kaggle")
    teacher = ttok = None; free_gpu()

ext_rows = [done[x["question"]] for x in external if x["question"] in done]
external_kept = [r for r in ext_rows if r["keep"]]
print(f"Giữ lại {len(external_kept)}/{len(ext_rows)} câu Kaggle "
      f"(sai đáp án/mơ hồ: {sum(not r['judge_ok'] for r in ext_rows)}, lời giải không đạt: {sum(r['judge_ok'] and not r['keep'] for r in ext_rows)})")
''')

# =====================================================================
md("""## 5. Ghép bộ dữ liệu (chia tập trước, đảo vị trí đáp án sau)

- **test:** 10% câu DB (người soạn, có lời giải thật) – không bao giờ dùng để train.
- **val:** 5% câu DB + 5% câu Kaggle (early stopping).
- **train:** phần còn lại. Câu DB được nhân đôi bằng cách đảo vị trí đáp án (trừ khi lời giải có nhắc chữ cái A–D).
- Định dạng lời giải thống nhất: `Đáp án X (từ). <giải thích>`.""")
code(r'''
def to_obj(question, options, correct_idx, topic, level, expl, letter):
    """Đặt đáp án đúng vào vị trí `letter` và xáo 3 nhiễu (seed cố định).
    letter = None -> giữ nguyên thứ tự gốc (bắt buộc khi lời giải có nhắc (A)/(B)...)."""
    ans = options[correct_idx]
    if letter is None:
        letter, opts = KEYS[correct_idx], list(options)
    else:
        wrong = [o for i, o in enumerate(options) if i != correct_idx]
        random.Random(zlib.crc32(f"{question}|{letter}".encode())).shuffle(wrong)
        pos = KEYS.index(letter)
        opts = wrong[:pos] + [ans] + wrong[pos:]
    expl = re.sub(r"^Đáp án\s*[A-D]?\s*(\([^)]*\))?\s*(đúng vì|đúng|:|\.)?\s*", "", norm(expl))
    expl = expl[:1].upper() + expl[1:]
    return {"question_text": question, "toeic_part": "Part5", "cefr_level": level, "topic": topic,
            "options": dict(zip(KEYS, opts)), "correct_answer": letter,
            "explanation_vi": f"Đáp án {letter} ({ans}). {expl}"}

def to_row(obj):
    return {"instruction": INSTRUCTION, "input": make_input(obj["topic"], obj["cefr_level"]),
            "output": json.dumps(obj, ensure_ascii=False)}

def split_by_topic(items, key, fracs, seed):
    by = collections.defaultdict(list)
    for it in items: by[it[key]].append(it)
    parts = [[] for _ in fracs] + [[]]
    rng = random.Random(seed)
    for _, its in sorted(by.items()):
        rng.shuffle(its)
        start = 0
        for i, f in enumerate(fracs):
            n = max(1, round(f * len(its))) if len(its) >= 5 else 0
            parts[i] += its[start:start + n]; start += n
        parts[-1] += its[start:]
    return parts

db_test, db_val, db_train = split_by_topic(db_records, "topic", [0.10, 0.05], SEED)
ext_val, ext_train = split_by_topic(external_kept, "topic", [0.05], SEED + 1)

def db_objs(rec, n_variants, offset):
    idx = KEYS.index(rec["correct_answer"])
    opts = [rec["options"][k] for k in KEYS]
    letters = [None]   # bản gốc: giữ nguyên thứ tự phương án như trong DB
    if n_variants > 1 and not LETTER_REF_RE.search(rec["explanation_vi"]):
        letters.append(KEYS[(idx + 1 + offset % 3) % 4])   # luôn khác vị trí gốc
    return [to_obj(rec["question_text"], opts, idx, rec["topic"], rec["cefr_level"], rec["explanation_vi"], L)
            for L in letters]

def ext_obj(r, i):
    return to_obj(r["question"], r["options"], r["answer_idx"], r["topic"], r["level"], r["explanation_vi"], KEYS[i % 4])

objs = {
    "train": [o for i, r in enumerate(db_train) for o in db_objs(r, 2, i)] + [ext_obj(r, i) for i, r in enumerate(ext_train)],
    "val": [o for r in db_val for o in db_objs(r, 1, 0)] + [ext_obj(r, i) for i, r in enumerate(ext_val)],
    "test": [o for r in db_test for o in db_objs(r, 1, 0)],
}
DATA = {}
for split, os_ in objs.items():
    good = [o for o in os_ if not backend_errors(o, o["topic"])]
    rows = [to_row(o) for o in good]
    random.Random(SEED).shuffle(rows)
    DATA[split] = rows
    write_jsonl(f"{WORK}/data/{split}.jsonl", rows)
    pos = collections.Counter(o["correct_answer"] for o in good)
    print(f"{split}: {len(rows)} dòng (bỏ {len(os_) - len(good)} dòng không qua validator backend) | đáp án {dict(sorted(pos.items()))}")

DATASET_STATS = {"db_records": len(db_records), "external_raw": len(external_raw), "external_clean": len(external),
                 "external_kept": len(external_kept), **{f"{k}_rows": len(v) for k, v in DATA.items()}}
report("dataset", f"Bộ dữ liệu: {DATASET_STATS}")
print(json.dumps(json.loads(DATA["train"][0]["output"]), ensure_ascii=False, indent=1))
''')

# =====================================================================
md("## 6. Train QLoRA (completion-only loss, đo loss từ Step 0)")
code(r'''
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training, PeftModel
from transformers import TrainingArguments, Trainer, EarlyStoppingCallback

stok = AutoTokenizer.from_pretrained(STUDENT_MODEL)
if stok.pad_token is None:
    stok.pad_token = stok.eos_token

def prompt_text(row):
    return stok.apply_chat_template([{"role": "system", "content": row["instruction"]},
                                     {"role": "user", "content": row["input"]}], tokenize=False, add_generation_prompt=True)

def encode(row):
    # tokenize prompt riêng rồi nối phần trả lời -> giống hệt lúc suy luận; nhãn prompt = -100
    p = stok(prompt_text(row), add_special_tokens=False)["input_ids"]
    a = stok(row["output"] + "<|im_end|>\n", add_special_tokens=False)["input_ids"]
    return {"input_ids": (p + a)[:MAX_LEN], "labels": ([-100] * len(p) + a)[:MAX_LEN]}

def collate(batch):
    m = max(len(b["input_ids"]) for b in batch)
    pad = stok.pad_token_id
    return {
        "input_ids": torch.tensor([b["input_ids"] + [pad] * (m - len(b["input_ids"])) for b in batch]),
        "labels": torch.tensor([b["labels"] + [-100] * (m - len(b["labels"])) for b in batch]),
        "attention_mask": torch.tensor([[1] * len(b["input_ids"]) + [0] * (m - len(b["input_ids"])) for b in batch]),
    }

train_ds = [encode(r) for r in DATA["train"]]
val_ds = [encode(r) for r in DATA["val"]]
print(f"train {len(train_ds)} | val {len(val_ds)} | token dài nhất {max(len(x['input_ids']) for x in train_ds)}")

model = AutoModelForCausalLM.from_pretrained(STUDENT_MODEL, quantization_config=BNB, device_map={"": 0},
                                             torch_dtype=torch.float16, attn_implementation="sdpa")
model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=True,
                                        gradient_checkpointing_kwargs={"use_reentrant": False})
model = get_peft_model(model, LoraConfig(r=LORA_R, lora_alpha=LORA_ALPHA, lora_dropout=LORA_DROPOUT, bias="none",
                                         task_type="CAUSAL_LM",
                                         target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]))
model.print_trainable_parameters()

steps_per_epoch = math.ceil(len(train_ds) / (BATCH_SIZE * GRAD_ACCUM))
total_steps = steps_per_epoch * NUM_EPOCHS
eval_steps = max(10, steps_per_epoch // 3)
common = dict(
    output_dir=f"{TMP}/checkpoints", num_train_epochs=NUM_EPOCHS, per_device_train_batch_size=BATCH_SIZE,
    per_device_eval_batch_size=8, gradient_accumulation_steps=GRAD_ACCUM, learning_rate=LEARNING_RATE,
    lr_scheduler_type="cosine", warmup_steps=max(1, int(0.03 * total_steps)), weight_decay=0.01,
    optim="paged_adamw_8bit", fp16=True, max_grad_norm=0.3, logging_steps=5, eval_steps=eval_steps,
    save_strategy="steps", save_steps=eval_steps, save_total_limit=2, load_best_model_at_end=True,
    metric_for_best_model="eval_loss", greater_is_better=False, gradient_checkpointing=True,
    gradient_checkpointing_kwargs={"use_reentrant": False}, remove_unused_columns=False,
    label_names=["labels"], report_to="none", seed=SEED)
try:
    args = TrainingArguments(eval_strategy="steps", **common)
except TypeError:   # transformers cũ
    args = TrainingArguments(evaluation_strategy="steps", **common)

class ReportProgress(transformers.TrainerCallback):
    def on_evaluate(self, args, state, control, metrics=None, **kw):
        if metrics and "eval_loss" in metrics and state.global_step > 0:
            report("train", f"step {state.global_step}/{state.max_steps} – val_loss {metrics['eval_loss']:.4f}")

trainer = Trainer(model=model, args=args, train_dataset=train_ds, eval_dataset=val_ds, data_collator=collate,
                  callbacks=[EarlyStoppingCallback(early_stopping_patience=2), ReportProgress()])
step0_train = trainer.evaluate(eval_dataset=random.Random(SEED).sample(train_ds, min(200, len(train_ds))),
                               metric_key_prefix="train0")["train0_loss"]
step0_val = trainer.evaluate()["eval_loss"]
report("train", f"Bắt đầu train {total_steps} step | step 0: train_loss {step0_train:.4f}, val_loss {step0_val:.4f}")

trainer.train()
trainer.save_model(ADAPTER_DIR); stok.save_pretrained(ADAPTER_DIR)
TRAIN_STATS = {"step0_train_loss": round(step0_train, 4), "step0_val_loss": round(step0_val, 4),
               "best_val_loss": round(float(trainer.state.best_metric), 4), "steps": trainer.state.global_step,
               "total_steps_planned": total_steps, "epochs": round(trainer.state.epoch or 0, 2)}
print(TRAIN_STATS)

import matplotlib.pyplot as plt
h = trainer.state.log_history
tr = [(0, step0_train)] + [(x["step"], x["loss"]) for x in h if "loss" in x and "eval_loss" not in x]
va = [(0, step0_val)] + [(x["step"], x["eval_loss"]) for x in h if "eval_loss" in x]
plt.figure(figsize=(8, 4.5))
plt.plot(*zip(*tr), label="Training loss", color="#2563eb", marker="o", ms=3)
plt.plot(*zip(*va), label="Validation loss", color="#dc2626", marker="s", ms=4)
plt.xlabel("Step"); plt.ylabel("Cross-entropy loss"); plt.title(f"english-qg – run #{RUN_ID}")
plt.grid(alpha=.3); plt.legend(); plt.tight_layout(); plt.savefig(f"{WORK}/loss_curve.png", dpi=150); plt.show()
pd.DataFrame(h).to_csv(f"{WORK}/train_log.csv", index=False)
''')

# =====================================================================
md("""## 7. Đánh giá: model gốc vs model đã fine-tune
`TEST` = prompt lấy từ tập test (câu DB), `ALL_COMBOS` = mọi tổ hợp chủ đề × trình độ.
Chỉ số: `json`, `fields`, `4_options`, `answer_ok`, `one_blank`, `match_request`, `copied_from_train` (thấp là tốt), `backend_valid`, `judge_ok`.""")
code(r'''
def metrics_for(output, topic, level):
    obj = parse_json(output)
    m = {"json": isinstance(obj, dict)}
    obj = obj if isinstance(obj, dict) else {}
    m["fields"] = all(k in obj for k in REQUIRED)
    o = obj.get("options") if isinstance(obj.get("options"), dict) else {}
    m["4_options"] = all(str(o.get(k, "")).strip() for k in KEYS) and len({str(o.get(k, "")).strip().lower() for k in KEYS}) == 4
    m["answer_ok"] = str(obj.get("correct_answer", "")).upper() in KEYS and m["4_options"]
    q = str(obj.get("question_text", ""))
    m["one_blank"] = len(BLANK_RE.findall(q)) == 1
    m["match_request"] = obj.get("topic") == topic and obj.get("cefr_level") == level and obj.get("toeic_part") == "Part5"
    m["copied_from_train"] = bool(q) and float((train_vec.transform([q]) @ train_mat.T).max()) >= 0.9
    m["backend_valid"] = m["fields"] and not backend_errors(obj, topic)
    return m

train_q = [json.loads(r["output"])["question_text"] for r in DATA["train"]]
train_vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit(train_q)
train_mat = train_vec.transform(train_q)

test_prompts = [(json.loads(r["output"])["topic"], json.loads(r["output"])["cefr_level"]) for r in DATA["test"]][:80]
present_topics = sorted({json.loads(r["output"])["topic"] for r in DATA["train"]})
EVAL_SETS = {"TEST": test_prompts, "ALL_COMBOS": [(t, l) for t in present_topics for l in LEVELS for _ in range(2)]}

def generate_set(prompts):
    convs = [[{"role": "system", "content": INSTRUCTION}, {"role": "user", "content": make_input(t, l)}] for t, l in prompts]
    return chat_generate(model, stok, convs, max_new_tokens=400, temperature=EVAL_TEMPERATURE, top_p=0.9,
                         repetition_penalty=1.15, batch_size=16)

report("eval", "Đánh giá model gốc và model đã fine-tune")
model.eval(); model.config.use_cache = True
records = []
for name, prompts in EVAL_SETS.items():
    for variant in ("base", "finetuned"):
        if variant == "base":
            with model.disable_adapter():
                outs = generate_set(prompts)
        else:
            outs = generate_set(prompts)
        for (t, l), o in zip(prompts, outs):
            records.append({"set": name, "model": variant, "topic": t, "level": l, "raw": o, **metrics_for(o, t, l)})
EVAL_DF = pd.DataFrame(records)
trainer = model = None; free_gpu()

if RUN_JUDGE_EVAL:
    teacher, ttok = load_4bit(TEACHER_MODEL)
    idx, items = [], []
    for i, r in EVAL_DF.iterrows():
        o = parse_json(r["raw"])
        if r["answer_ok"] and r["one_blank"] and isinstance(o, dict):
            opts = [o["options"][k] for k in KEYS]
            items.append({"question": o["question_text"], "options": opts, "answer_idx": KEYS.index(str(o["correct_answer"]).upper())})
            idx.append(i)
    EVAL_DF["judge_ok"] = False
    if items:
        EVAL_DF.loc[idx, "judge_ok"] = run_judge(teacher, ttok, items)
    teacher = ttok = None; free_gpu()

cols = [c for c in ["json", "fields", "4_options", "answer_ok", "one_blank", "match_request", "copied_from_train",
                    "backend_valid", "judge_ok"] if c in EVAL_DF]
summary = (EVAL_DF.groupby(["set", "model"])[cols].mean() * 100).round(1)
summary.to_csv(f"{WORK}/eval_metrics.csv")
display(summary)
EVAL_SUMMARY = {s: {m: summary.loc[(s, m)].to_dict() for m in ("base", "finetuned")} for s in EVAL_SETS}

ft = EVAL_DF[(EVAL_DF.model == "finetuned") & EVAL_DF.fields].sample(frac=1, random_state=SEED).head(30)
review = []
for _, r in ft.iterrows():
    o = parse_json(r["raw"])
    review.append({"topic": r["topic"], "level": r["level"], "question": o.get("question_text"),
                   **{k: (o.get("options") or {}).get(k) for k in KEYS}, "correct": o.get("correct_answer"),
                   "explanation_vi": o.get("explanation_vi"), "judge_ok": r.get("judge_ok"), "human_ok": "", "note": ""})
pd.DataFrame(review).to_csv(f"{WORK}/manual_review.csv", index=False, encoding="utf-8-sig")
EVAL_DF.to_json(f"{WORK}/eval_outputs.jsonl", orient="records", lines=True, force_ascii=False)
report("eval", "TEST finetuned: " + ", ".join(f"{k}={v}%" for k, v in EVAL_SUMMARY["TEST"]["finetuned"].items()))
''')

# =====================================================================
md("## 8. Gộp LoRA → GGUF `Q4_K_M` + Modelfile")
code(r'''
report("export", "Gộp LoRA và xuất GGUF Q4_K_M")
MERGED_DIR = f"{TMP}/merged"
base = AutoModelForCausalLM.from_pretrained(STUDENT_MODEL, torch_dtype=torch.float16, device_map={"": "cpu"},
                                            low_cpu_mem_usage=True)
merged = PeftModel.from_pretrained(base, ADAPTER_DIR).merge_and_unload()
merged.save_pretrained(MERGED_DIR, safe_serialization=True, max_shard_size="2GB")
stok.save_pretrained(MERGED_DIR)
base = merged = None; gc.collect()
''')

code(r'''
!rm -rf {TMP}/llama.cpp && git clone -q --depth 1 https://github.com/ggml-org/llama.cpp {TMP}/llama.cpp
!pip install -q sentencepiece protobuf {TMP}/llama.cpp/gguf-py
!which cmake > /dev/null || pip install -q cmake
!python {TMP}/llama.cpp/convert_hf_to_gguf.py {MERGED_DIR} --outtype f16 --outfile {TMP}/model-f16.gguf
!cmake -S {TMP}/llama.cpp -B {TMP}/llama.cpp/build -DGGML_CUDA=OFF -DLLAMA_CURL=OFF > /dev/null
!cmake --build {TMP}/llama.cpp/build --target llama-quantize -j 4 > /dev/null
!{TMP}/llama.cpp/build/bin/llama-quantize {TMP}/model-f16.gguf {WORK}/{GGUF_NAME} Q4_K_M
!rm -rf {TMP}/model-f16.gguf {MERGED_DIR}
if not os.path.exists(f"{WORK}/{GGUF_NAME}"):
    raise RuntimeError("Xuất GGUF thất bại – xem log llama.cpp ở trên")
print(f"GGUF: {os.path.getsize(f'{WORK}/{GGUF_NAME}') / 1e9:.2f} GB")

Q3 = '"' * 3
MODELFILE = "\n".join([
    f"FROM ./models/{GGUF_NAME}", "",
    "TEMPLATE " + Q3 + "{{- if .System }}<|im_start|>system",
    "{{ .System }}<|im_end|>",
    "{{ end }}{{- if .Prompt }}<|im_start|>user",
    "{{ .Prompt }}<|im_end|>",
    "{{ end }}<|im_start|>assistant",
    "{{ .Response }}<|im_end|>",
    Q3, "",
    f"PARAMETER temperature {EVAL_TEMPERATURE}",
    "PARAMETER top_p 0.9",
    "PARAMETER repeat_penalty 1.15",
    "PARAMETER num_ctx 2048",
    'PARAMETER stop "<|im_start|>"',
    'PARAMETER stop "<|im_end|>"', "",
    "SYSTEM " + Q3 + INSTRUCTION + Q3, "",
])
with open(f"{WORK}/Modelfile", "w", encoding="utf-8") as f:
    f.write(MODELFILE)
print(MODELFILE)
''')

# =====================================================================
md("## 9. Đẩy model lên Hugging Face và gửi kết quả về web")
code(r'''
MODEL_URL, upload_note = None, ""
try:
    from kaggle_secrets import UserSecretsClient
    HF_TOKEN = UserSecretsClient().get_secret("HF_TOKEN")
except Exception:
    HF_TOKEN = None

if HF_TOKEN:
    from huggingface_hub import HfApi
    hf = HfApi(token=HF_TOKEN)
    repo = HF_REPO_ID or f"{hf.whoami()['name']}/vibeenglish-english-qg"
    report("upload", f"Đẩy GGUF lên Hugging Face {repo}")
    hf.create_repo(repo, private=True, exist_ok=True)
    for name in (GGUF_NAME, "Modelfile", "eval_metrics.csv", "loss_curve.png"):
        hf.upload_file(path_or_fileobj=f"{WORK}/{name}", path_in_repo=f"runs/{RUN_ID}/{name}", repo_id=repo,
                       commit_message=f"english-qg run #{RUN_ID}")
    MODEL_URL = f"https://huggingface.co/{repo}/resolve/main/runs/{RUN_ID}/{GGUF_NAME}"
else:
    upload_note = " Không có secret HF_TOKEN → tải file .gguf ở tab Output của notebook."

METRICS = {"dataset": DATASET_STATS, "training": TRAIN_STATS, "eval": EVAL_SUMMARY,
           "base_model": STUDENT_MODEL, "teacher_model": TEACHER_MODEL}
report("done", f"Hoàn tất run #{RUN_ID}." + upload_note, status="succeeded", metrics=METRICS, model_url=MODEL_URL)
print("MODEL_URL:", MODEL_URL)
!ls -lh {WORK}
''')


def to_nb(cells):
    out = []
    for kind, src in cells:
        lines = src.split("\n")
        c = {"cell_type": kind, "metadata": {}, "source": [l + "\n" for l in lines[:-1]] + [lines[-1]]}
        if kind == "code":
            c.update({"execution_count": None, "outputs": []})
        out.append(c)
    return {"cells": out,
            "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
                         "language_info": {"name": "python"},
                         # Cấu hình phiên mà Kaggle đọc từ chính file notebook (giống notebook tạo trên web Kaggle)
                         "kaggle": {"accelerator": "nvidiaTeslaT4", "isGpuEnabled": True, "isInternetEnabled": True,
                                    "language": "python", "sourceType": "notebook"}},
            "nbformat": 4, "nbformat_minor": 5}


if __name__ == "__main__":
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(to_nb(CELLS), f, ensure_ascii=False, indent=1)
    print("Đã ghi", OUT, f"({len(CELLS)} cell)")
