import { Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { Shipment } from '../../../../shared/types/shipment.types';
import { numberToLiteral } from '../../lib/number-to-literal';

export function printThermalTicket() {
  const source = document.getElementById('thermal-ticket');
  if (!source) {
    window.print();
    return;
  }

  const clone = source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print, style').forEach((el) => el.remove());

  const origin = window.location.origin;
  const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <base href="${origin}/" />
    <title>Comprobante NORTHSTAR</title>
    <style>
      @page { size: 80mm auto; margin: 4mm; }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #000000;
        font-family: Arial, Helvetica, sans-serif;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .ticket-shell {
        width: 72mm;
        margin: 0 auto;
        padding: 6px;
        text-align: center;
        font-size: 11px;
        line-height: 1.35;
      }
      .ticket-header { display: flex; align-items: center; justify-content: center; gap: 8px; }
      .ticket-logo { width: 34px; height: 34px; border-radius: 50%; border: 1px solid #000; object-fit: cover; }
      .ticket-brand { text-align: left; }
      .ticket-title { font-size: 16px; font-weight: 900; letter-spacing: 0.14em; margin: 0; }
      .ticket-sub { font-size: 8px; font-weight: 700; letter-spacing: 0.1em; margin: 1px 0 0; }
      .ticket-guide { border-top: 1px dashed #000; border-bottom: 1px dashed #000; margin: 8px 0; padding: 8px 0; }
      .ticket-guide-num { font-size: 26px; font-weight: 900; letter-spacing: 0.1em; margin: 2px 0; }
      .ticket-qr-wrap { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; margin: 10px auto; text-align: center; }
      .ticket-qr { display: inline-block; border: 1px solid #111; padding: 6px; background: #fff; }
      .ticket-qr svg { display: block; width: 128px; height: 128px; }
      .ticket-qr-note { display: block; width: 100%; text-align: center; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #334155; }
      .ticket-details { margin-top: 8px; text-align: left; font-size: 11px; }
      .ticket-details p { margin: 2px 0; }
      .ticket-footer { margin-top: 10px; border-top: 1px dashed #000; padding-top: 6px; font-size: 9px; }
    </style>
  </head>
  <body>
    <div class="ticket-shell">${clone.innerHTML}</div>
  </body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 1200);
    }
  };

  iframe.addEventListener('load', () => window.setTimeout(triggerPrint, 80), {
    once: true,
  });
  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}

export default function ThermalTicket({ shipment }: { shipment: Shipment }) {
  const amount = Number(shipment.totalAmount);
  const trackingUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?guia=${encodeURIComponent(shipment.guideNumber)}`
      : `/?guia=${encodeURIComponent(shipment.guideNumber)}`;

  return (
    <div className="space-y-3">
      <div className="no-print flex items-center justify-between">
        <div>
          <p className="eyebrow">Comprobante térmico</p>
          <h2 className="display-heading text-lg">Guía #{shipment.guideNumber}</h2>
        </div>
        <button
          type="button"
          onClick={printThermalTicket}
          className="ns-btn-primary px-4 py-2 text-xs"
        >
          <Printer className="h-4 w-4" />
          <span>Imprimir / PDF</span>
        </button>
      </div>

      <article
        id="thermal-ticket"
        className="mx-auto w-full max-w-[302px] border border-black/15 bg-white p-4 text-center text-xs text-black shadow print:border-0 print:shadow-none"
      >
        <div className="ticket-header flex items-center justify-center gap-2.5">
          <img
            src="/brand/northstar-globe.png"
            alt="NORTHSTAR"
            className="ticket-logo h-9 w-9 rounded-full border border-black/20 object-cover"
          />
          <div className="ticket-brand text-left">
            <p className="ticket-title text-lg font-black leading-none tracking-[0.16em]">NORTHSTAR</p>
            <p className="ticket-sub mt-0.5 text-[9px] font-bold tracking-[0.14em]">
              TRANSPORTADORA DE ENCOMIENDAS
            </p>
          </div>
        </div>

        <div className="ticket-guide my-3 border-y border-dashed border-black py-3">
          <p className="text-[11px] font-bold uppercase tracking-wider">N° DE GUÍA</p>
          <p className="ticket-guide-num text-3xl font-black tracking-widest">{shipment.guideNumber}</p>
          {(shipment.originBranch?.code || shipment.destinationBranch?.code) && (
            <p className="mt-1 text-[11px] font-extrabold uppercase">
              {shipment.originBranch?.code ?? 'ORI'} → {shipment.destinationBranch?.code ?? 'DES'}
            </p>
          )}
        </div>

        <div className="ticket-qr-wrap flex flex-col items-center justify-center gap-1.5">
          <div className="ticket-qr inline-block border border-black/20 bg-white p-2">
            <QRCodeSVG
              value={trackingUrl}
              size={128}
              level="M"
              marginSize={2}
              bgColor="#ffffff"
              fgColor="#000000"
            />
          </div>
          <span className="ticket-qr-note block w-full text-center text-[9px] font-bold uppercase tracking-wider text-black/75">
            Escanea para rastrear tu guía
          </span>
        </div>

        <div className="ticket-details mt-3 space-y-0.5 text-left">
          <p><strong>Remitente:</strong> {shipment.sender.fullName}</p>
          <p>
            <strong>Consignatario:</strong> {shipment.consignee.fullName}
            {shipment.consignee.ciNit ? ` (${shipment.consignee.ciNit})` : ''}
          </p>
          <p><strong>Modalidad:</strong> {shipment.paymentType.replaceAll('_', ' ')}</p>
          <p><strong>Total:</strong> Bs {amount.toFixed(2)} ({shipment.isPaid ? 'PAGADO' : 'PENDIENTE'})</p>
          <p className="mt-2 text-[10px] font-semibold uppercase">{numberToLiteral(amount)}</p>
        </div>

        <p className="ticket-footer mt-4 border-t border-dashed border-black pt-3 text-[10px]">
          Conserve este comprobante para rastrear o recoger su encomienda.
        </p>
      </article>
    </div>
  );
}
