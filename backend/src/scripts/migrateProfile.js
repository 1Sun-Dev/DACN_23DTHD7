const { pool } = require('../config/db');

async function migrateProfile() {
  try {
    console.log('🔄 Checking profile columns...');
    const [colsUsers] = await pool.query("SHOW COLUMNS FROM users LIKE 'full_name'");
    if (colsUsers.length === 0) {
      await pool.query("ALTER TABLE users ADD COLUMN full_name VARCHAR(120) DEFAULT NULL AFTER username");
      console.log('✅ Added full_name to users');
    } else {
      console.log('ℹ️ full_name already exists in users');
    }

    const [colsPhone] = await pool.query("SHOW COLUMNS FROM users LIKE 'phone'");
    if (colsPhone.length === 0) {
      await pool.query("ALTER TABLE users ADD COLUMN phone VARCHAR(20) DEFAULT NULL AFTER email");
      console.log('✅ Added phone to users');
    } else {
      console.log('ℹ️ phone already exists in users');
    }

    const [colsGoal] = await pool.query("SHOW COLUMNS FROM learner_profiles LIKE 'daily_goal_minutes'");
    if (colsGoal.length === 0) {
      await pool.query("ALTER TABLE learner_profiles ADD COLUMN daily_goal_minutes INT DEFAULT 30 NOT NULL");
      console.log('✅ Added daily_goal_minutes to learner_profiles');
    } else {
      console.log('ℹ️ daily_goal_minutes already exists in learner_profiles');
    }

    const [colsLvl] = await pool.query("SHOW COLUMNS FROM learner_profiles LIKE 'current_level'");
    if (colsLvl.length === 0) {
      await pool.query("ALTER TABLE learner_profiles ADD COLUMN current_level ENUM('A1','A2','B1','B2','C1','C2','TOEIC','IELTS') DEFAULT 'A1' NOT NULL");
      console.log('✅ Added current_level to learner_profiles');
    } else {
      console.log('ℹ️ current_level already exists in learner_profiles');
    }

    console.log('🎉 Profile columns verified and ready!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
  } finally {
    await pool.end();
  }
}

migrateProfile();
