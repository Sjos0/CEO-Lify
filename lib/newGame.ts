import { db, doc, getDoc, setDoc, addDoc, collection } from '@/lib/localdb';
import { VERSAO } from '@/lib/correio';

// Cria o perfil local e o e-mail inicial na primeira abertura; devolve o perfil.
export async function ensureProfile(uid: string) {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return snap.data();

  const profile = {
    uid, email: '', displayName: 'CEO', photoURL: '',
    personalCash: 0, totalNetWorth: 0, createdAt: Date.now(),
    turns: 50, lastTurnUpdate: Date.now(), startedAtRound: 1, lastRoundUpdate: 1, versaoVista: VERSAO,
  };
  await addDoc(collection(db, 'emails'), {
    ownerId: uid,
    sender: 'Pai',
    subject: 'Bem vindo ao Counter',
    content: 'Filho,\n\nSei que você sempre sonhou em ter seu próprio negócio. A jornada não será fácil, haverá altos e baixos, mas acredito no seu potencial.\n\nEstou te enviando uma pequena ajuda para você dar o primeiro passo. Use com sabedoria.\n\nEstou orgulhoso de você.\n\nCom carinho,\nPai',
    isRead: false, hasAttachment: true, attachmentType: 'cash', attachmentValue: 50000,
    isClaimed: false, timestamp: Date.now(),
  });
  await setDoc(ref, profile);
  return profile;
}
