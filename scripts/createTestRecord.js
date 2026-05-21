import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, serverTimestamp } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyB5uFPOodD-28XhIKXVa9zC-u3UeAXm7DE",
  authDomain: "hr-onboarding-sytem.firebaseapp.com",
  projectId: "hr-onboarding-sytem",
  storageBucket: "hr-onboarding-sytem.firebasestorage.app",
  messagingSenderId: "1082943344002",
  appId: "1:1082943344002:web:3e61aff73fb1f4d468939b"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function createTest() {
  try {
    const docRef = await addDoc(collection(db, 'submissions'), {
      type: 'undertaking',
      traineeName: 'VIVEK TEST',
      traineeEmail: 'vivu6164@gmail.com',
      startDate: '2026-05-11',
      endDate: '2026-05-21', // Matches Today!
      timestamp: serverTimestamp(),
      location: 'Antigravity Test',
      designation: 'Tester'
    });
    console.log('✅ Success! Test record created with ID:', docRef.id);
    process.exit(0);
  } catch (e) {
    console.error('❌ Error adding test record:', e);
    process.exit(1);
  }
}

createTest();
