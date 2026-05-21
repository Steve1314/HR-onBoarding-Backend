import admin from 'firebase-admin';
import axios from 'axios';

// --- CONFIGURATION ---
const FIREBASE_SERVICE_ACCOUNT = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

const EMAILJS_SERVICE_ID = process.env.VITE_EMAILJS_SERVICE_ID;
const EMAILJS_TEMPLATE_ID = process.env.VITE_EMAILJS_TEMPLATE_ID_STEP2; 
const EMAILJS_PUBLIC_KEY = process.env.VITE_EMAILJS_PUBLIC_KEY;
const EMAILJS_PRIVATE_KEY = process.env.VITE_EMAILJS_PRIVATE_KEY;

// Initialize Firebase Admin
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(FIREBASE_SERVICE_ACCOUNT)
  });
}
const db = admin.firestore();

async function runAutoOnboarding() {
  console.log('🚀 Starting Daily Assessment Link Check (ADMIN MODE)...');
  
  const today = new Date();
  const dayOfWeek = today.getDay(); // 0 = Sunday, 6 = Saturday

  if (dayOfWeek === 0 || dayOfWeek === 6) {
    console.log('📅 It is a weekend. Skipping check.');
    process.exit(0);
  }

  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(today.getTime() + istOffset);
  const todayStr = istTime.toISOString().split('T')[0];

  console.log(`Checking for trainees whose 8-day training ends on: ${todayStr}`);

  // 1. Fetch all 'undertaking' (Step 1) submissions where endDate matches today
  const submissionsRef = db.collection('submissions');
  const snapshot = await submissionsRef
    .where('type', '==', 'undertaking')
    .where('endDate', '==', todayStr)
    .get();

  console.log(`Found ${snapshot.size} trainees whose training period ends today.`);

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const email = data.traineeEmail;
    const name = data.traineeName;

    // 2. Check if they ALREADY have a Step 2 / Assessment entry
    const checkSnapshot = await submissionsRef
      .where('traineeEmail', '==', email)
      .where('type', '==', 'assessment')
      .get();

    if (checkSnapshot.empty) {
      console.log(`✅ Sending Assessment Link to: ${name} (${email})`);
      
      const SITE_URL = 'https://slategrey-emu-602047.hostingersite.com';
      const assessmentLink = `${SITE_URL}/?view=assessment&name=${encodeURIComponent(name)}&start=${data.startDate}&end=${data.endDate}`;

      try {
        // 3. Send Email via EmailJS REST API
        await axios.post('https://api.emailjs.com/api/v1.0/email/send', {
          service_id: EMAILJS_SERVICE_ID,
          template_id: EMAILJS_TEMPLATE_ID,
          user_id: EMAILJS_PUBLIC_KEY,
          accessToken: EMAILJS_PRIVATE_KEY,
          template_params: {
            trainee_name: name,
            to_name: name,
            trainee_email: email,
            email: email,
            start_date: data.startDate,
            end_date: data.endDate,
            assessment_link: assessmentLink,
            subject: `Action Required: Training Assessment for ${name}`
          }
        });
        
        console.log(`Successfully sent to ${email}`);
      } catch (err) {
        console.error(`❌ Failed to send to ${email}:`, err.response ? err.response.data : err.message);
      }
    } else {
      console.log(`⏭️ Skipping ${name}: Already completed assessment.`);
    }
  }

  console.log('✅ Daily Check Finished.');
  process.exit(0);
}

runAutoOnboarding().catch(err => {
  console.error('CRITICAL ERROR:', err);
  process.exit(1);
});

