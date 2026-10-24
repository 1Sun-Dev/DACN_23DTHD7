const { pool } = require('../config/db');

async function seedExercises() {
  try {
    const [existing] = await pool.query('SELECT COUNT(*) as cnt FROM exercises');
    if (existing[0].cnt > 0) {
      return;
    }

    // Lấy 1 khóa học mẫu
    const [courses] = await pool.query('SELECT id FROM courses LIMIT 1');
    const courseId = courses.length > 0 ? courses[0].id : null;

    // Lấy 1 bài giảng mẫu
    const [lessons] = await pool.query('SELECT id FROM lessons LIMIT 1');
    const lessonId = lessons.length > 0 ? lessons[0].id : null;

    const sampleExercises = [
      {
        course_id: courseId,
        lesson_id: lessonId,
        title: 'IELTS Writing Task 2: Remote Work & Online Education',
        description: 'Some people believe that working and studying from home brings more benefits to society, while others disagree. Discuss both views and give your opinion. (Write at least 250 words).',
        skill_type: 'Writing',
        allowed_file_types: 'text,pdf,docx'
      },
      {
        course_id: courseId,
        lesson_id: lessonId,
        title: 'Business Writing: Professional Email to Reschedule a Meeting',
        description: 'Write a formal business email of 120-150 words to your overseas client requesting to reschedule an important quarterly project review meeting due to an unexpected scheduling conflict. Propose two alternative time slots.',
        skill_type: 'Writing',
        allowed_file_types: 'text,pdf,docx'
      },
      {
        course_id: courseId,
        lesson_id: lessonId,
        title: 'IELTS Speaking Part 2: Describe a Memorable Journey',
        description: 'Describe a memorable journey you took in the past. You should say: Where you went, Who you went with, What you did there, and explain why this trip was so memorable and impactful to you. (Record your voice for 1-2 minutes).',
        skill_type: 'Speaking',
        allowed_file_types: 'webm,mp3,wav,ogg'
      },
      {
        course_id: courseId,
        lesson_id: lessonId,
        title: 'TOEIC Speaking: Express an Opinion on Job Automation',
        description: 'Do you agree or disagree with the statement that artificial intelligence and automation will replace human customer service agents in the next 5 years? Give reasons and examples to support your view. (Speak for 60 seconds).',
        skill_type: 'Speaking',
        allowed_file_types: 'webm,mp3,wav,ogg'
      }
    ];

    for (const ex of sampleExercises) {
      await pool.query(
        `INSERT INTO exercises (course_id, lesson_id, title, description, skill_type, allowed_file_types)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [ex.course_id, ex.lesson_id, ex.title, ex.description, ex.skill_type, ex.allowed_file_types]
      );
    }

    console.log('✅ [Seed] Đã khởi tạo 4 bài tập thực hành mẫu (Writing & Speaking)!');
  } catch (err) {
    console.warn('⚠️ [Seed Exercises Warning]:', err.message);
  }
}

if (require.main === module) {
  seedExercises().then(() => process.exit(0));
}

module.exports = seedExercises;
