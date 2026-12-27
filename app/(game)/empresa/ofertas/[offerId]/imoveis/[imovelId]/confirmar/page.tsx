import { comercioOffers, propertiesList } from '@/lib/gameData';
import Client from './Client';

export const generateStaticParams = () =>
  comercioOffers.flatMap((o) => propertiesList.map((p) => ({ offerId: o.id, imovelId: p.id })));

export default function Page() {
  return <Client />;
}
