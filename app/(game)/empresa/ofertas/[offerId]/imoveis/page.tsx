import { comercioOffers } from '@/lib/gameData';
import Client from './Client';

export const generateStaticParams = () => comercioOffers.map((o) => ({ offerId: o.id }));

export default function Page() {
  return <Client />;
}
