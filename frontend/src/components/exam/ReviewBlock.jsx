import { CheckCircle2, XCircle, Lightbulb, FileText, Languages, Tag } from 'lucide-react';
import { AudioBlock, ImageGallery, PassageHtml, RevealBox } from './ExamMedia';
import { optionKey, displayNumber, isListeningOnlyOption, isTwoColumnBlock } from '../../utils/examDisplay';

/**
 * Một câu ở chế độ xem đáp án.
 * showUserAnswer = true (trang kết quả): tô phương án học viên chọn và đúng/sai.
 */
const ReviewQuestion = ({ question, index, showUserAnswer }) => {
  const correct = String(question.correct_answer || '').trim().toUpperCase();
  const selected = String(question.selected_answer || '').trim().toUpperCase();
  const isCorrect = showUserAnswer ? Boolean(question.is_correct) : null;
  const options = question.options || [];
  const lettersOnly = options.length > 0 && options.every(isListeningOnlyOption);

  return (
    <div
      id={`review-q-${question.id}`}
      className={`border rounded-2xl p-4 sm:p-5 space-y-3 ${
        !showUserAnswer ? 'border-slate-200 bg-white' : isCorrect ? 'border-emerald-200 bg-emerald-50/20' : 'border-rose-200 bg-rose-50/20'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-bold text-xs bg-slate-900 text-white px-2.5 py-1 rounded-md">Câu {displayNumber(question, index)}</span>
          {question.topic && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500" title="Dạng câu hỏi">
              <Tag className="w-3 h-3" /> {question.topic}
            </span>
          )}
        </div>
        {showUserAnswer &&
          (isCorrect ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" /> Đúng
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full">
              <XCircle className="w-3.5 h-3.5" /> {selected ? 'Sai' : 'Bỏ trống'}
            </span>
          ))}
      </div>

      <AudioBlock src={question.audio_url} compact />
      {question.image_url && <ImageGallery urls={[question.image_url]} />}

      {question.question_text && (
        <div className="font-semibold text-slate-900 text-sm leading-relaxed whitespace-pre-line">{question.question_text}</div>
      )}

      <div className={lettersOnly ? 'flex flex-wrap gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2'}>
        {options.map((opt) => {
          const key = optionKey(opt);
          const isCorrectOption = key === correct || Boolean(opt.is_correct);
          const isUserChoice = showUserAnswer && key === selected;
          let style = 'border-slate-200 bg-white text-slate-700';
          if (isCorrectOption) style = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold';
          else if (isUserChoice) style = 'border-rose-400 bg-rose-50 text-rose-900';

          return (
            <div key={key} className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-xs ${style} ${lettersOnly ? 'pr-3' : ''}`}>
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                  isCorrectOption ? 'bg-emerald-600 text-white' : isUserChoice ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {key}
              </span>
              {!isListeningOnlyOption(opt) && <span className="flex-1">{opt.option_text}</span>}
              {isUserChoice && !isCorrectOption && <span className="text-[10px] font-bold text-rose-700">Bạn chọn</span>}
            </div>
          );
        })}
      </div>

      {question.transcript && (
        <RevealBox title="Transcript" icon={FileText} tone="slate">
          {question.transcript}
        </RevealBox>
      )}
      {question.explanation_vi && (
        <RevealBox title="Giải thích chi tiết" icon={Lightbulb} tone="amber" defaultOpen={showUserAnswer && !isCorrect}>
          {question.explanation_vi}
        </RevealBox>
      )}
    </div>
  );
};

/**
 * Một khối câu hỏi (1 câu đơn hoặc 1 nhóm câu dùng chung đoạn văn/audio/ảnh) ở chế độ xem đáp án.
 * @param {{ block: ReturnType<import('../../utils/examDisplay').buildQuestionBlocks>[number], showUserAnswer?: boolean }} props
 */
const ReviewBlock = ({ block, showUserAnswer = false }) => {
  const { group, items } = block;
  const first = items[0];
  const last = items[items.length - 1];
  const twoCol = isTwoColumnBlock(block);

  const questionList = (
    <div className="space-y-3">
      {items.map(({ question, index }) => (
        <ReviewQuestion key={question.id ?? index} question={question} index={index} showUserAnswer={showUserAnswer} />
      ))}
    </div>
  );

  if (!group) return questionList;

  return (
    <div className="border border-slate-200 rounded-3xl p-4 sm:p-5 bg-slate-50/50 space-y-4">
      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
        {items.length > 1
          ? `Câu ${displayNumber(first.question, first.index)}–${displayNumber(last.question, last.index)}`
          : `Câu ${displayNumber(first.question, first.index)}`}
      </div>

      <AudioBlock src={group.audio_url} />

      <div className={twoCol ? 'grid grid-cols-1 lg:grid-cols-2 gap-5 items-start' : 'space-y-4'}>
        {(group.passage_html || group.image_urls?.length > 0) && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 lg:sticky lg:top-20 lg:max-h-[80vh] lg:overflow-y-auto">
            <ImageGallery urls={group.image_urls} />
            <PassageHtml html={group.passage_html} />
          </div>
        )}
        <div className="space-y-3">
          {group.transcript && (
            <RevealBox title="Transcript" icon={FileText} tone="slate">
              {group.transcript}
            </RevealBox>
          )}
          {group.translation_vi && (
            <RevealBox title="Bản dịch tiếng Việt" icon={Languages} tone="violet">
              {group.translation_vi}
            </RevealBox>
          )}
          {questionList}
        </div>
      </div>
    </div>
  );
};

export default ReviewBlock;
