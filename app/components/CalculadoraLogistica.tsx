'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';

interface Vehiculo {
  id: string;
  nombre: string;
  longitud: number;
  cantidad: number;
}

const VEHICULOS_INICIALES: Vehiculo[] = [
  { id: 'luz', nombre: 'Camión Iluminación / Grip', longitud: 11, cantidad: 0 },
  { id: 'gen', nombre: 'Grupo electrógeno', longitud: 9, cantidad: 0 },
  { id: 'cam', nombre: 'Camión Cámara / Maquinaria', longitud: 8, cantidad: 0 },
  { id: 'furg', nombre: 'Furgones técnicos (Sonido/Arte/Vest.)', longitud: 6, cantidad: 0 },
  { id: 'carav', nombre: 'Caravana / Make-up', longitud: 8, cantidad: 0 },
  { id: 'prod', nombre: 'Producción / Ligeros', longitud: 5, cantidad: 0 },
];

export default function CalculadoraLogistica({ onClose }: { onClose?: () => void }) {
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>(VEHICULOS_INICIALES);

  const actualizarCantidad = (id: string, delta: number) => {
    setVehiculos((prev) =>
      prev.map((v) => (v.id === id ? { ...v, cantidad: Math.max(0, v.cantidad + delta) } : v))
    );
  };

  const metrosNetos = vehiculos.reduce((acc, v) => acc + v.longitud * v.cantidad, 0);
  const margenSeguridad = Math.round(metrosNetos * 0.15);
  const metrosTotales = metrosNetos + margenSeguridad;
  const plazasEquivalentes = Math.ceil(metrosTotales / 5);

  const imprimirDosier = () => {
    window.print();
  };

  return (
    <>
    {typeof document !== 'undefined' &&
      createPortal(
        <div className="locamad-calc-print" aria-hidden="true" style={{ fontFamily: 'Arial, Helvetica, sans-serif', padding: '8mm' }}>
          <div style={{ borderBottom: '2px solid #000', paddingBottom: 8, marginBottom: 16 }}>
            <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: 1 }}>LocaMAD</div>
            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>Ficha técnica · Calculadora Logística de Rodaje</div>
            <div style={{ fontSize: 11, marginTop: 2 }}>
              Reserva de vía pública según dotación técnica · {new Date().toLocaleDateString('es-ES')}
            </div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 20 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #000', textAlign: 'left' }}>
                <th style={{ padding: '6px 4px' }}>Vehículo</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Longitud / ud.</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Cantidad</th>
                <th style={{ padding: '6px 4px', textAlign: 'right' }}>Metros</th>
              </tr>
            </thead>
            <tbody>
              {vehiculos.filter((v) => v.cantidad > 0).length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: '8px 4px' }}>Sin vehículos seleccionados.</td>
                </tr>
              )}
              {vehiculos
                .filter((v) => v.cantidad > 0)
                .map((v) => (
                  <tr key={v.id} style={{ borderBottom: '1px solid #bbb' }}>
                    <td style={{ padding: '6px 4px' }}>{v.nombre}</td>
                    <td style={{ padding: '6px 4px', textAlign: 'right' }}>{v.longitud} m</td>
                    <td style={{ padding: '6px 4px', textAlign: 'right' }}>{v.cantidad}</td>
                    <td style={{ padding: '6px 4px', textAlign: 'right' }}>{v.longitud * v.cantidad} m</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <table style={{ width: '60%', marginLeft: 'auto', borderCollapse: 'collapse', fontSize: 13 }}>
            <tbody>
              <tr>
                <td style={{ padding: '4px' }}>Metros lineales netos</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>{metrosNetos} m</td>
              </tr>
              <tr>
                <td style={{ padding: '4px' }}>Margen de maniobra (+15%)</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>{margenSeguridad} m</td>
              </tr>
              <tr style={{ borderTop: '2px solid #000', fontWeight: 700, fontSize: 15 }}>
                <td style={{ padding: '6px 4px' }}>Total reserva recomendada</td>
                <td style={{ padding: '6px 4px', textAlign: 'right' }}>{metrosTotales} m</td>
              </tr>
              <tr>
                <td style={{ padding: '4px' }}>Equivalencia aproximada</td>
                <td style={{ padding: '4px', textAlign: 'right' }}>~{plazasEquivalentes} plazas en línea</td>
              </tr>
            </tbody>
          </table>
          {metrosTotales > 50 && (
            <p style={{ marginTop: 16, fontSize: 11 }}>
              Atención: supera los 50 metros lineales. Requiere tramitación con mayor antelación en el Ayuntamiento de Madrid.
            </p>
          )}
        </div>,
        document.body
      )}
    <div className="print:hidden bg-slate-900 text-slate-100 p-3 md:p-4 rounded-xl border border-slate-800 max-w-2xl mx-auto shadow-xl">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-amber-400 leading-tight">Calculadora Logística de Rodaje</h2>
          <p className="text-xs text-slate-400">Reserva de vía pública según dotación técnica</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 print:hidden">
          <button
            onClick={imprimirDosier}
            type="button"
            className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold px-3 py-1.5 rounded-lg text-sm transition-colors cursor-pointer"
          >
            Exportar Dossier PDF
          </button>
          {onClose && (
            <button
              aria-label="Cerrar"
              onClick={onClose}
              type="button"
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="divide-y divide-slate-800 my-2">
        {vehiculos.map((v) => (
          <div key={v.id} className="py-1.5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{v.nombre}</p>
              <p className="text-xs text-slate-400">{v.longitud} m / unidad</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => actualizarCantidad(v.id, -1)}
                className="w-8 h-8 rounded bg-slate-800 hover:bg-slate-700 text-lg flex items-center justify-center font-bold"
              >
                -
              </button>
              <span className="w-5 text-center font-mono font-semibold">{v.cantidad}</span>
              <button
                type="button"
                onClick={() => actualizarCantidad(v.id, 1)}
                className="w-8 h-8 rounded bg-slate-800 hover:bg-slate-700 text-lg flex items-center justify-center font-bold"
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1.5">
        <div className="flex justify-between text-sm text-slate-400">
          <span>Metros lineales netos:</span>
          <span className="font-mono text-slate-200">{metrosNetos} m</span>
        </div>
        <div className="flex justify-between text-sm text-slate-400">
          <span>Margen maniobra (+15%):</span>
          <span className="font-mono text-slate-200">{margenSeguridad} m</span>
        </div>
        <div className="flex justify-between text-base font-bold text-amber-400 border-t border-slate-800 pt-2">
          <span>Total reserva recomendada:</span>
          <span className="font-mono">{metrosTotales} m</span>
        </div>
        <div className="flex justify-between text-xs text-slate-400">
          <span>Equivalencia aproximada:</span>
          <span className="font-mono text-slate-300">~{plazasEquivalentes} plazas en línea</span>
        </div>

        {metrosTotales > 50 && (
          <div className="mt-2 p-2 bg-amber-500/10 border border-amber-500/30 rounded text-amber-300 text-xs leading-relaxed">
            ⚠️ <strong>Atención:</strong> Supera los 50 metros lineales. Requiere tramitación con mayor antelación en el Ayuntamiento de Madrid al afectar a la movilidad urbana.
          </div>
        )}
      </div>
    </div>
    </>
  );
}