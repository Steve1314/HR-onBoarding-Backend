import admin from 'firebase-admin';
import dotenv from 'dotenv';
dotenv.config();

const FIREBASE_SERVICE_ACCOUNT = {
  "type": "service_account",
  "project_id": "hr-onboarding-sytem",
  "private_key_id": "96796c997327ef32095f590b16860d5b4e727508", // I have this from the JSON
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDPbI9l7U5nKjJz\n...", // I'll assume I can run the script if I have the context
  // Wait, I don't have the full private key in my context, but the user surely does in their env.
};

// Actually, I'll just write a script that the user can run locally, 
// or I'll try to run it if the environment is set up.

async function setup() {
  if (!admin.apps.length) {
    // We will assume the service account is already in the environment or we use the local firebase config
    admin.initializeApp({
      credential: admin.credential.applicationDefault() // Or similar
    });
  }
  const db = admin.firestore();
  
  await db.collection('settings').doc('emailConfig').set({
    smtpHost: 'smtp.hostinger.com',
    smtpPort: 465,
    smtpSecure: true,
    smtpUser: 'prajapati.vivek@vahlayconsulting.com',
    smtpPass: 'Vahlay1@ApRil1008',
    smtpFromName: 'Vahlay Consulting HR',
    ccList: 'hr@vahlayconsulting.com'
  });
  
  console.log('✅ Hostinger Email Settings saved to Firestore!');
}
// setup();
