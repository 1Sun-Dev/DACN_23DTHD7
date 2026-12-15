/**
 * Selector HTML của study4 (khảo sát từ đề 6852, 12/2026).
 * Khi study4 đổi giao diện: sửa file này + chạy lại `npm run test:study4-parser`.
 */
module.exports = {
  details: {
    // Mỗi Part là 1 khối, nằm trong .tab-pane#partcontent-<partId>
    partWrapper: '.test-questions-wrapper',
    partTabLink: 'a[href^="#partcontent-"]',
    singleItem: 'question-item-wrapper', // class, con trực tiếp của partWrapper (Part 1, 2, 5)
    groupItem: 'question-group-wrapper', // class, con trực tiếp của partWrapper (Part 3, 4, 6, 7)
    contextWrapper: '.context-wrapper',
    passageLeftColumn: '.question-twocols-left',
    contextContent: '.context-content',
    contextAudio: '.context-audio',
    contextImage: '.context-image',
    contextTranscript: '.context-transcript',
    collapseBody: '.collapse',
    audioSource: 'audio source[src]',
    question: '.question-wrapper',
    questionNumber: '.question-number strong',
    questionText: '.question-text',
    option: '.question-answers .form-check',
    optionInput: 'input[type="radio"]',
    optionLabel: 'label',
    correctOptionInput: 'input.correct', // chỉ có khi người làm chọn đúng
    correctAnswerText: '.text-success', // "Đáp án đúng:X" – chỉ có khi người làm chọn sai/bỏ qua
    explanation: '.question-explanation-wrapper .collapse'
  },
  result: {
    answerItem: '.result-answers-item',
    answerNumber: '.question-number',
    answerKey: '.text-answerkey',
    tagTable: 'table.table-striped',
    overviewPane: '#nav-overview', // bảng tổng hợp lặp lại các Part -> bỏ qua
    tagQuestionLink: 'a.result-question-item'
  },
  // Khoảng số câu chuẩn của đề TOEIC Listening & Reading
  partRanges: [
    ['Part1', 1, 6],
    ['Part2', 7, 31],
    ['Part3', 32, 70],
    ['Part4', 71, 100],
    ['Part5', 101, 130],
    ['Part6', 131, 146],
    ['Part7', 147, 200]
  ]
};
