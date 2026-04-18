import { db } from '@/config/firebase';
import { collection, query, where, getDocs, doc, writeBatch, updateDoc } from 'firebase/firestore';

export async function processOfflineRoundsForUser(userId: string, missedRounds: number) {
  if (missedRounds <= 0) return;

  const companiesSnapshot = await getDocs(query(collection(db, 'companies'), where('ownerId', '==', userId)));
  if (companiesSnapshot.empty) return;

  const batch = writeBatch(db);
  let hasUpdates = false;

  for (const companyDoc of companiesSnapshot.docs) {
    const company = companyDoc.data();
    const companyId = companyDoc.id;

    // Fetch employees
    const empQuery = query(collection(db, 'employees'), where('companyId', '==', companyId));
    const empSnapshot = await getDocs(empQuery);
    
    let totalSalary = 0;
    let totalComms = 0;
    
    empSnapshot.forEach(empDoc => {
      const emp = empDoc.data();
      totalSalary += emp.salary || 0;
      totalComms += emp.skills?.comms || 0;
    });

    // Fetch inventory in showroom
    const invQuery = query(collection(db, 'inventory'), where('companyId', '==', companyId), where('location', '==', 'showroom'));
    const invSnapshot = await getDocs(invQuery);
    const inventoryItems = invSnapshot.docs.map(d => ({ id: d.id, ...d.data() }));

    let currentCompanyCash = company.companyCash || 0;
    let totalSalesValueAccumulated = 0;

    // Simulate for each missed round
    for (let r = 0; r < missedRounds; r++) {
      let totalSalesValue = 0;
      const visitors = Math.floor(Math.random() * 20) + 5; 
      
      for (const item of inventoryItems as any[]) {
        if (item.quantity <= 0) continue;

        const chance = 10 + (item.qualityStars * 2) + (totalComms * 0.5);
        for (let i = 0; i < visitors; i++) {
          if (item.quantity <= 0) break;
          if (Math.random() * 100 < chance) {
            item.quantity -= 1;
            totalSalesValue += item.sellPrice;
          }
        }
      }

      totalSalesValueAccumulated += totalSalesValue;
      const netProfit = totalSalesValue - totalSalary;
      currentCompanyCash += netProfit;
    }

    // Apply inventory updates
    for (const item of inventoryItems as any[]) {
      batch.update(doc(db, 'inventory', item.id), { quantity: item.quantity });
      hasUpdates = true;
    }

    // Apply company cash update
    batch.update(companyDoc.ref, { companyCash: currentCompanyCash });
    hasUpdates = true;

    // Optional: Log a single summary message per company for the offline period
    if (missedRounds > 0 && totalSalesValueAccumulated > 0) {
       const logsRef = doc(collection(db, 'activity_logs'));
       batch.set(logsRef, {
         companyId,
         ownerId: userId,
         message: `Progresso Offline (${missedRounds} rodadas): Vendas totais R$ ${totalSalesValueAccumulated.toFixed(2)}, Salários R$ ${(totalSalary * missedRounds).toFixed(2)}.`,
         type: 'system',
         value: totalSalesValueAccumulated - (totalSalary * missedRounds),
         timestamp: Date.now()
       });
       hasUpdates = true;
    }
  }

  if (hasUpdates) {
    await batch.commit();
  }
}
