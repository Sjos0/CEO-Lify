export default function Abertura() {
  return (
    <div role="status" aria-label="Carregando" className="fixed inset-0 z-50 flex items-center justify-center bg-[#9C29A2]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icones/app.png" alt="" className="w-40 animate-pulse" style={{ imageRendering: 'pixelated' }} />
    </div>
  );
}
