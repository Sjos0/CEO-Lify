import { NextResponse } from 'next/server';
import { db } from '@/config/firebase';
import { collection, getDocs, doc, updateDoc, addDoc, query, where } from 'firebase/firestore';

export async function POST(request: Request) {
  try {
    // In a real app, verify a secret token to ensure only the cron job can call this
    
    const companiesSnapshot = await getDocs(collection(db, 'companies'));
    
    const updates = [];

    for (const companyDoc of companiesSnapshot.docs) {
      const company = companyDoc.data();
      const companyId = companyDoc.id;
      const ownerId = company.ownerId;

      // 1. Get employees to calculate total salary and skills
      const empQuery = query(collection(db, 'employees'), where('companyId', '==', companyId));
      const empSnapshot = await getDocs(empQuery);
      
      let totalSalary = 0;
      let totalComms = 0;
      
      empSnapshot.forEach(empDoc => {
        const emp = empDoc.data();
        totalSalary += emp.salary || 0;
        totalComms += emp.skills?.comms || 0;
      });

      // 2. Get inventory in showroom
      const invQuery = query(collection(db, 'inventory'), where('companyId', '==', companyId), where('location', '==', 'showroom'));
      const invSnapshot = await getDocs(invQuery);

      let totalSalesValue = 0;
      let itemsSold = 0;

      // 3. Simulate sales
      const visitors = Math.floor(Math.random() * 20) + 5; // 5 to 25 visitors
      
      for (const invDoc of invSnapshot.docs) {
        const item = invDoc.data();
        if (item.quantity <= 0) continue;

        // Simple formula: base chance 10% + quality + comms
        const chance = 10 + (item.qualityStars * 2) + (totalComms * 0.5);
        
        for (let i = 0; i < visitors; i++) {
          if (item.quantity <= 0) break;
          
          if (Math.random() * 100 < chance) {
            // Sale!
            item.quantity -= 1;
            totalSalesValue += item.sellPrice;
            itemsSold += 1;
            
            // Log the sale
            updates.push(
              addDoc(collection(db, 'activity_logs'), {
                companyId,
                ownerId,
                message: `Venda de 1x ${item.name} por R$ ${item.sellPrice.toFixed(2)}`,
                type: 'sale',
                value: item.sellPrice,
                timestamp: Date.now()
              })
            );
            
            // Update inventory quantity
            updates.push(
              updateDoc(doc(db, 'inventory', invDoc.id), {
                quantity: item.quantity
              })
            );
          }
        }
      }

      // 4. Update company cash
      const netProfit = totalSalesValue - totalSalary;
      const newCash = (company.companyCash || 0) + netProfit;

      updates.push(
        updateDoc(doc(db, 'companies', companyId), {
          companyCash: newCash
        })
      );

      // Log visitors
      updates.push(
        addDoc(collection(db, 'activity_logs'), {
          companyId,
          ownerId,
          message: `${visitors} visitantes no seu estabelecimento.`,
          type: 'system',
          value: 0,
          timestamp: Date.now()
        })
      );
    }

    await Promise.all(updates);

    return NextResponse.json({ success: true, processed: companiesSnapshot.size });
  } catch (error) {
    console.error('Tick error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
