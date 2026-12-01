import { sonarAviso } from '../lib/preferencias.js';
import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Info,
  Inbox,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { TONES } from '../lib/constants.js';

// ---------- Botones ----------

export function buttonClasses({ variant = 'primary', size = 'md', fullWidth = false } = {}) {
  const variantes = {
    primary: 'bg-naranja-cromado text-white shadow-cromado hover:brightness-110 disabled:bg-chrome-700 disabled:shadow-none',
    secondary: 'bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:text-slate-500 border border-slate-700',
    outline: 'border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 hover:text-white disabled:text-slate-500',
    ghost: 'text-slate-300 hover:bg-slate-800/80 hover:text-white disabled:text-slate-500',
    danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm disabled:bg-rose-900/50',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm disabled:bg-emerald-900/50',
  };
  const tamanos = {
    sm: 'min-h-9 px-3 text-sm',
    md: 'min-h-11 px-4 text-sm',
    lg: 'min-h-12 px-5 text-base',
  };
  return `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed ${variantes[variant]} ${tamanos[size]} ${fullWidth ? 'w-full' : ''}`;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon: LeftIcon = undefined,
  rightIcon: RightIcon = undefined,
  className = '',
  children,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${buttonClasses({ variant, size, fullWidth })} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : LeftIcon ? <LeftIcon className="h-4 w-4" aria-hidden="true" /> : null}
      {children}
      {RightIcon && !loading ? <RightIcon className="h-4 w-4" aria-hidden="true" /> : null}
    </button>
  );
}

// ---------- Contenedores ----------

export function Card({ title, subtitle, actions, children, className = '', bodyClassName = '' }) {
  return (
    <section className={`rounded-2xl border border-[#333944] bg-[#23272e] text-[#e7ecf3] shadow-card ${className}`}>
      {(title || actions) && (
        <header className="flex flex-col gap-3 border-b border-[#333944] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {title && <h2 className="text-base font-bold text-[#e7ecf3] sm:text-lg">{title}</h2>}
            {subtitle && <p className="mt-1 text-sm text-[#9aa6b5]">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={`px-5 py-5 sm:px-6 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function Badge({ children, tone = 'gris', icon: Icon, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONES[tone] || TONES.gris} ${className}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'brand', loading = false, centrada = false }) {
  const tonos = {
    brand: 'bg-brand-950/60 text-brand-400 border border-brand-800/40',
    verde: 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/40',
    amarillo: 'bg-amber-950/60 text-amber-400 border border-amber-800/40',
    rojo: 'bg-rose-950/60 text-rose-400 border border-rose-800/40',
    morado: 'bg-violet-950/60 text-violet-400 border border-violet-800/40',
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#333944] bg-[#23272e] p-5 shadow-card">
        <Skeleton className="h-10 w-10 rounded-xl" />
        <Skeleton className="mt-4 h-4 w-24" />
        <Skeleton className="mt-2 h-8 w-16" />
        <Skeleton className="mt-2 h-3 w-32" />
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border border-[#333944] bg-[#23272e] p-5 shadow-card transition-shadow hover:shadow-md ${centrada ? 'flex flex-col items-center justify-center text-center' : ''}`}>
      {Icon && (
        <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tonos[tone] || tonos.brand}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <p className={`font-medium text-[#9aa6b5] ${centrada ? 'text-base' : 'mt-4 text-sm'}`}>{label}</p>
      <p className={`font-bold tracking-tight text-[#e7ecf3] ${centrada ? 'mt-2 text-3xl' : 'mt-1 text-2xl'}`}>{value ?? '—'}</p>
      {hint && <p className="mt-1 text-xs text-[#6a7585]">{hint}</p>}
    </div>
  );
}

// ---------- Formularios ----------

const campoBase =
  'block w-full rounded-xl border border-[#333944] bg-[#2b3038] px-3.5 py-2.5 text-sm text-[#e7ecf3] placeholder:text-[#6a7585] transition-colors focus:border-[#ff8a00] focus:outline-none focus:ring-2 focus:ring-[#ff8a00]/20 disabled:bg-[#1c1f24] disabled:text-[#6a7585]';

export function Field({ label, htmlFor, help, error, required = false, children, className = '' }) {
  return (
    <div className={`min-w-0 ${className}`}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-slate-300">
          {label}
          {required && <span className="ml-1 text-rose-400" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 flex items-start gap-1 text-xs font-medium text-rose-400">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      ) : help ? (
        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{help}</p>
      ) : null}
    </div>
  );
}

function normalizarEntrada(evento, transformar, maxLength) {
  if (evento.nativeEvent?.isComposing) return;
  const campo = evento.currentTarget;
  const { value, selectionStart, selectionEnd, selectionDirection } = campo;
  const normalizar = (valor) => transformar(valor).slice(0, maxLength);
  const texto = normalizar(value);
  if (texto === value) return;
  campo.value = texto;
  if (selectionStart !== null && selectionEnd !== null) {
    campo.setSelectionRange(
      normalizar(value.slice(0, selectionStart)).length,
      normalizar(value.slice(0, selectionEnd)).length,
      selectionDirection,
    );
  }
}

export function Input({ label, help = undefined, error = undefined, required = undefined, className = '', containerClassName = '', id = undefined, type = 'text', alElegirFecha = undefined, mostrarAyer = true, autoComplete = undefined, conservarFormato = false, formato = undefined, maxLength = undefined, max = undefined, min = undefined, inputMode = undefined, pattern = undefined, onChange = undefined, ...props }) {
  const usarMayusculas = !conservarFormato && ['text', 'search'].includes(type)
    && !autoComplete?.split(' ').some((token) => ['current-password', 'new-password', 'email'].includes(token));
  const limite = maxLength ?? (formato === 'nombre' ? 120 : formato === 'cedula' ? 9
    : type === 'tel' ? 20 : type === 'email' ? 255 : type === 'url' ? 500
    : usarMayusculas || type === 'search' ? 255 : undefined);
  const transformar = (valor) => {
    if (formato === 'cedula') return valor.replace(/[^0-9]/g, '');
    if (type === 'tel') return valor.replace(/[^0-9+() -]/g, '').replace(/(?!^)\+/g, '');
    const texto = formato === 'nombre' ? valor.replace(/[^\p{L}\p{M} ]/gu, '') : valor;
    return usarMayusculas ? texto.toLocaleUpperCase('es') : texto;
  };
  const generado = useId();
  const inputId = id || generado;
  const hoy = alElegirFecha && new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());
  const ayer = hoy && new Date(Date.parse(hoy) - 86_400_000).toISOString().slice(0, 10);
  return (
    <Field label={label} htmlFor={inputId} help={help} error={error} required={required} className={containerClassName}>
      <input id={inputId} type={type} autoComplete={autoComplete}
        maxLength={limite} min={min ?? (type === 'number' ? 0 : undefined)}
        max={max ?? (type === 'number' ? 1_000_000_000 : undefined)}
        inputMode={inputMode ?? (formato === 'cedula' ? 'numeric' : undefined)}
        pattern={pattern ?? (formato === 'nombre' ? '[\\p{L}\\p{M} ]*\\p{L}[\\p{L}\\p{M} ]*' : formato === 'cedula' ? '[0-9]{1,9}' : undefined)}
        onChange={(evento) => {
          if (formato || type === 'tel' || usarMayusculas) normalizarEntrada(evento, transformar, limite);
          onChange?.(evento);
        }}
        className={`${campoBase} ${error ? 'border-rose-500' : ''} ${className}`} aria-invalid={Boolean(error)} {...props} />
      {hoy && (
        <div className="mt-2 flex flex-wrap gap-2">
          {[['Hoy', hoy], ...(mostrarAyer ? [['Ayer', ayer]] : [])].map(([titulo, fecha]) => (
            <button key={titulo} type="button" aria-pressed={props.value === fecha}
              disabled={props.disabled || props.readOnly || Boolean(min && fecha < min || max && fecha > max)}
              onClick={() => alElegirFecha(fecha)}
              className="rounded-full border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 aria-pressed:border-orange-500 disabled:opacity-50">
              {titulo}
            </button>
          ))}
        </div>
      )}
    </Field>
  );
}

export function SelectorBuscable({ children, buscable = true, nombre = 'opciones', id = undefined, className = '', ...props }) {
  const generado = useId();
  const selectId = id || generado;
  const buscador = useRef(null);
  const control = useRef(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const normalizar = (texto) => String(texto).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');
  const termino = abierto ? normalizar(busqueda.trim()) : '';
  const textoDe = (contenido) => React.Children.toArray(contenido).join(' ');
  const filtrar = (opciones) => React.Children.toArray(opciones).flatMap((opcion) => {
    if (!React.isValidElement(opcion)) return [opcion];
    if (opcion.type === 'optgroup' || opcion.type === React.Fragment) {
      const visibles = filtrar(opcion.props.children);
      return visibles.length ? [React.cloneElement(opcion, {}, visibles)] : [];
    }
    if (opcion.type !== 'option') return [opcion];
    const texto = textoDe(opcion.props.children);
    const valor = opcion.props.value ?? texto;
    const seleccionado = props.value ?? control.current?.value ?? props.defaultValue;
    return valor === '' || String(valor) === String(seleccionado) || normalizar(texto).includes(termino) ? [opcion] : [];
  });
  const limpiar = () => { setBusqueda(''); setAbierto(false); };
  useEffect(() => { if (abierto) buscador.current?.focus(); }, [abierto]);
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-1">
        <select ref={control} id={selectId} className={`min-w-0 ${className}`} {...props}
          onChange={(e) => { props.onChange?.(e); limpiar(); }}>
          {termino ? filtrar(children) : children}
        </select>
        {buscable && <button type="button" aria-label={`Buscar en ${nombre}`} aria-expanded={abierto}
          disabled={props.disabled} onClick={() => { if (abierto) limpiar(); else setAbierto(true); }}
          className="shrink-0 rounded-lg border border-slate-700 p-2 text-slate-400 hover:text-brand-400 focus-visible:outline focus-visible:outline-brand-500 disabled:opacity-50">
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>}
      </div>
      {abierto && buscable && !props.disabled && <input ref={buscador} id={selectId + '-buscar'} type="search"
        aria-label={`Buscar en ${nombre}`} aria-controls={selectId} value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'ArrowDown') {
            e.preventDefault();
            control.current?.focus();
          }
          if (e.key === 'Escape') {
            e.stopPropagation();
            limpiar();
            control.current?.focus();
          }
        }}
        placeholder="Buscar opciones…" className={`${campoBase} mt-1`} />}
    </div>
  );
}

export function Select({ label, help = undefined, error = undefined, required = undefined, options = [], children = undefined, buscable = true, className = '', containerClassName = '', id = undefined, ...props }) {
  const generado = useId();
  const selectId = id || generado;
  return (
    <Field label={label} htmlFor={selectId} help={help} error={error} required={required} className={containerClassName}>
      <SelectorBuscable id={selectId} nombre={label || props['aria-label'] || 'opciones'} buscable={buscable}
        className={`${campoBase} ${error ? 'border-rose-500' : ''} ${className}`}
        aria-invalid={Boolean(error)} required={required} {...props}>
        {children}
        {options.map((opcion) => (
          <option key={opcion.value} value={opcion.value} className="bg-slate-900 text-slate-100">
            {opcion.label}
          </option>
        ))}
      </SelectorBuscable>
    </Field>
  );
}

export function Textarea({ label, help, error, required, rows = 3, className = '', containerClassName = '', id, maxLength = 1000, onChange, ...props }) {
  const generado = useId();
  const textareaId = id || generado;
  return (
    <Field label={label} htmlFor={textareaId} help={help} error={error} required={required} className={containerClassName}>
      <textarea id={textareaId} rows={rows} maxLength={maxLength}
        onChange={(evento) => { normalizarEntrada(evento, (valor) => valor.toLocaleUpperCase('es'), maxLength); onChange?.(evento); }}
        className={`${campoBase} resize-y ${error ? 'border-rose-500' : ''} ${className}`} aria-invalid={Boolean(error)} {...props} />
    </Field>
  );
}

// ---------- Modales y ayudas ----------

const TAMANOS_MODAL = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };
const MODALES_ABIERTOS = [];
let overflowAntesDelModal = '';

export function Modal({
  open,
  onClose,
  onBack = undefined,
  backDisabled = undefined,
  title,
  description = undefined,
  children,
  footer,
  size = 'md',
  abierto = undefined,
  alCerrar = undefined,
  titulo = undefined,
  descripcion = undefined,
}) {
  const estaAbierto = abierto !== undefined ? abierto : open;
  const cerrar = alCerrar || onClose;
  const tituloModal = titulo || title;
  const descripcionModal = descripcion || description;
  const ventana = useRef(null);
  const cerrarActual = useRef(cerrar);
  cerrarActual.current = cerrar;

  useEffect(() => {
    if (!estaAbierto) return undefined;
    const modal = ventana.current;
    if (!MODALES_ABIERTOS.length) overflowAntesDelModal = document.body.style.overflow;
    MODALES_ABIERTOS.push(modal);
    document.body.style.overflow = 'hidden';
    const manejarTecla = (evento) => {
      if (evento.key === 'Escape' && MODALES_ABIERTOS.at(-1) === modal) cerrarActual.current?.();
    };
    document.addEventListener('keydown', manejarTecla);
    return () => {
      MODALES_ABIERTOS.splice(MODALES_ABIERTOS.indexOf(modal), 1);
      if (!MODALES_ABIERTOS.length) document.body.style.overflow = overflowAntesDelModal;
      document.removeEventListener('keydown', manejarTecla);
    };
  }, [estaAbierto]);

  if (!estaAbierto) return null;

  return createPortal(
    <div ref={ventana} className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={tituloModal}>
      <div className="absolute inset-0 bg-slate-950/75" onClick={cerrar} aria-hidden="true" />
      <div className={`relative flex max-h-[calc(100dvh-env(safe-area-inset-top))] w-full min-h-0 flex-col overflow-hidden sm:max-h-[calc(100dvh-2rem)] rounded-t-2xl border border-[#333944] bg-[#23272e] text-[#e7ecf3] shadow-2xl sm:rounded-2xl ${TAMANOS_MODAL[size] || TAMANOS_MODAL.md}`}>
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#333944] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {onBack && (
              <Button size="sm" variant="ghost" leftIcon={ChevronLeft} onClick={onBack} disabled={backDisabled} className="mb-1">
                Volver al dashboard
              </Button>
            )}
            <h2 className="text-lg font-bold text-[#e7ecf3]">{tituloModal}</h2>
            {descripcionModal && <p className="mt-1 text-sm leading-relaxed text-[#9aa6b5]">{descripcionModal}</p>}
          </div>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar ventana"
            className="-mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#9aa6b5] transition-colors hover:bg-[#2b3038] hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
        {footer && <footer className="shrink-0 border-t border-[#333944] bg-[#1c1f24] px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  title = '¿Estás seguro?',
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  onConfirm,
  loading = false,
  variant = 'danger',
  abierto,
  alCerrar,
  titulo,
  mensaje,
  peligro = true,
  alConfirmar,
}) {
  const estaAbierto = abierto !== undefined ? abierto : open;
  const cerrar = alCerrar || onClose;
  const tituloDiag = titulo || title;
  const descDiag = mensaje || description;
  const confirmar = alConfirmar || onConfirm;

  return (
    <Modal
      abierto={estaAbierto}
      alCerrar={cerrar}
      titulo={tituloDiag}
      descripcion={descDiag}
      size="sm"
      footer={
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button variant={peligro ? 'danger' : variant} onClick={confirmar} loading={loading} fullWidth className="sm:w-auto">
            {confirmLabel}
          </Button>
          <Button variant="outline" onClick={cerrar} disabled={loading} fullWidth className="sm:w-auto">
            {cancelLabel}
          </Button>
        </div>
      }
    >
      <div className="flex items-start gap-3 rounded-xl border border-amber-800/40 bg-amber-950/40 p-4 text-amber-200">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
        <p className="text-sm leading-relaxed">
          Esta acción requiere confirmación. Verifica que los datos sean correctos antes de proceder.
        </p>
      </div>
    </Modal>
  );
}

export function HelpTip() {
  return null;
}

export function EmptyState({ title, description, actionLabel, onAction, icon: Icon = Inbox, secondary }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-6 py-12 text-center text-slate-200">
      <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-700 bg-[#161b22] text-brand-400 shadow-sm">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-bold text-slate-100">{title}</h3>
      {description && <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">{description}</p>}
      {actionLabel && onAction && (
        <Button className="mt-5" onClick={onAction} size="lg">
          {actionLabel}
        </Button>
      )}
      {secondary && <div className="mt-3 text-sm text-slate-400">{secondary}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-md bg-slate-800 ${className}`} aria-hidden="true" />;
}

export function Pagination({ page, totalPages, onChange, totalItems }) {
  const paginas = Math.max(1, Number(totalPages) || 1);
  if (paginas <= 1) return null;

  const inicio = Math.max(1, Math.min(page - 2, paginas - 4));
  const fin = Math.min(paginas, Math.max(5, inicio + 4));
  const numeros = Array.from({ length: fin - inicio + 1 }, (_, indice) => inicio + indice);

  return (
    <nav className="mt-5 flex flex-col items-center gap-3 sm:flex-row sm:justify-between" aria-label="Paginación">
      <p className="text-xs text-slate-400">
        Página <strong className="text-slate-200">{page}</strong> de {paginas}
        {totalItems !== undefined ? ` · ${totalItems} registros` : ''}
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm font-medium text-slate-300 disabled:opacity-40 hover:bg-slate-700"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Anterior
        </button>
        {numeros.map((numero) => (
          <button
            key={numero}
            type="button"
            onClick={() => onChange(numero)}
            aria-current={numero === page ? 'page' : undefined}
            className={`hidden h-10 w-10 items-center justify-center rounded-xl text-sm font-semibold sm:inline-flex ${
              numero === page ? 'bg-brand-600 text-white' : 'border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {numero}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={page >= paginas}
          className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 text-sm font-medium text-slate-300 disabled:opacity-40 hover:bg-slate-700"
        >
          Siguiente <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

// ---------- Notificaciones ----------

const ToastContext = createContext(null);

export function useToast() {
  const contexto = useContext(ToastContext);
  if (!contexto) throw new Error('useToast debe usarse dentro de ToastProvider.');
  return contexto;
}

const ESTILOS_TOAST = {
  success: { icon: CheckCircle2, clase: 'border-emerald-800/60 bg-emerald-950/90 text-emerald-200', rol: 'status' },
  error: { icon: AlertCircle, clase: 'border-rose-800/60 bg-rose-950/90 text-rose-200', rol: 'alert' },
  info: { icon: Info, clase: 'border-blue-800/60 bg-blue-950/90 text-blue-200', rol: 'status' },
  warning: { icon: AlertTriangle, clase: 'border-amber-800/60 bg-amber-950/90 text-amber-200', rol: 'status' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const quitar = useCallback((id) => {
    setToasts((actuales) => actuales.filter((toast) => toast.id !== id));
  }, []);

  const mostrar = useCallback(
    (mensaje, tipo = 'success', detalle = '') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((actuales) => [...actuales.slice(-3), { id, mensaje, tipo, detalle }]);
      void sonarAviso(tipo);
      window.setTimeout(() => quitar(id), 5500);
      return id;
    },
    [quitar],
  );

  const valor = useMemo(
    () => ({
      toast: mostrar,
      success: (mensaje, detalle) => mostrar(mensaje, 'success', detalle),
      error: (mensaje, detalle) => mostrar(mensaje, 'error', detalle),
      info: (mensaje, detalle) => mostrar(mensaje, 'info', detalle),
      warning: (mensaje, detalle) => mostrar(mensaje, 'warning', detalle),
      quitar,
    }),
    [mostrar, quitar],
  );

  return (
    <ToastContext.Provider value={valor}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 bottom-24 z-[120] flex flex-col gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-96"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const estilo = ESTILOS_TOAST[toast.tipo] || ESTILOS_TOAST.info;
          const Icono = estilo.icon;
          return (
            <div
              key={toast.id}
              role={estilo.rol}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-panel animate-fade-in ${estilo.clase}`}
            >
              <Icono className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">{toast.mensaje}</p>
                {toast.detalle && <p className="mt-1 text-xs leading-relaxed opacity-80">{toast.detalle}</p>}
              </div>
              <button
                type="button"
                onClick={() => quitar(toast.id)}
                aria-label="Cerrar notificación"
                className="-mr-1 -mt-1 rounded-lg p-1.5 opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
