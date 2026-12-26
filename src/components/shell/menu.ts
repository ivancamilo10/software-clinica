import { Sparkles, UserPlus, CreditCard, SquaresFour, LifeBuoy, Mail, CalendarCheck, CalendarPlus, ChatsCircle, HourglassMedium, BellRinging, UserFocus, ClipboardText, Diamond, Wallet, Handshake, Receipt, Coins, Stethoscope, Key, Buildings, PenNib, Scroll, Camera, FileText, Package, Smiley, ListChecks, ShoppingBag, Bank, ChartBar, Star, Door, BookOpen, ScanFace, ImagePlus, Play, Activity } from "@/components/iconos";
import type { Permiso } from "@/lib/permisos";

/** Menú en el orden en que avanza el trabajo: el día, la persona, el dinero, la mejora y los ajustes. */
export const grupos = [
  {
    titulo: "Hoy",
    items: [
      { href: "/", label: "Mi día", icon: SquaresFour, permiso: "panel" },
      { href: "/agenda", label: "Agenda", icon: CalendarCheck, permiso: "agenda" },
      { href: "/chat", label: "Chat de WhatsApp", icon: ChatsCircle, permiso: "chat" },
      { href: "/tareas", label: "Tareas", icon: ListChecks, permiso: "tareas" },
      { href: "/guia", label: "Guía", icon: BookOpen, permiso: "guia" },
    ],
  },
  {
    titulo: "Pacientes",
    items: [
      { href: "/pacientes", label: "Pacientes", icon: UserFocus, permiso: "pacientes" },
      { href: "/historias", label: "Historias clínicas", icon: ClipboardText, permiso: "historia" },
      { href: "/fotos", label: "Fotos", icon: Camera, permiso: "fotos" },
      { href: "/galeria", label: "Galería", icon: ImagePlus, permiso: "fotos" },
      { href: "/vitrina", label: "Vitrina de resultados", icon: Sparkles, permiso: "fotos" },
      { href: "/mapa-facial", label: "Mapa facial", icon: ScanFace, permiso: "consultar" },
      { href: "/presupuestos", label: "Presupuestos", icon: FileText, permiso: "presupuestos" },
      { href: "/packs", label: "Paquetes", icon: Diamond, permiso: "packs" },
      { href: "/seguimiento", label: "Seguimiento", icon: Stethoscope, permiso: "tareas" },
      { href: "/huecos", label: "Huecos por llenar", icon: CalendarPlus, permiso: "agendar" },
      { href: "/recuperar", label: "Por recuperar", icon: UserPlus, permiso: "tareas" },
    ],
  },
  {
    // La venta de productos es un negocio aparte de los servicios médicos.
    titulo: "Productos",
    items: [
      { href: "/ventas", label: "Vender productos", icon: ShoppingBag, permiso: "inventario" },
      { href: "/inventario", label: "Productos", icon: Package, permiso: "inventario" },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { href: "/caja", label: "Caja", icon: Wallet, permiso: "caja" },
      { href: "/deudas", label: "Pacientes que deben", icon: CreditCard, permiso: "caja" },
      { href: "/factura-electronica", label: "Factura electrónica", icon: Receipt, permiso: "facturaElectronica" },
      { href: "/facturacion", label: "Facturación EPS", icon: Bank, permiso: "facturacion" },
      { href: "/convenios", label: "Convenios y tarifas", icon: Handshake, permiso: "convenios" },
      { href: "/honorarios", label: "Honorarios", icon: Coins, permiso: "honorarios" },
    ],
  },
  {
    titulo: "Cómo vamos",
    items: [
      { href: "/indicadores", label: "Indicadores", icon: ChartBar, permiso: "indicadores" },
      { href: "/informe-mensual", label: "Informe mensual", icon: Mail, permiso: "verIngresos" },
      { href: "/resultados", label: "Resultados del mes", icon: Camera, permiso: "resultados" },
      { href: "/supervision", label: "Calidad de atención", icon: Star, permiso: "supervision" },
      { href: "/encuestas", label: "Satisfacción", icon: Smiley, permiso: "encuestas" },
      { href: "/auditoria", label: "Auditoría", icon: Scroll, permiso: "auditoria" },
    ],
  },
  {
    titulo: "Configuración",
    items: [
      { href: "/automatizaciones", label: "Automatizaciones", icon: Activity, permiso: "configuracion" },
      { href: "/salas", label: "Salas y servicios", icon: Door, permiso: "salas" },
      { href: "/pantalla", label: "Pantalla de la sala", icon: Play, permiso: "salas" },
      { href: "/disponibilidad", label: "Horarios", icon: HourglassMedium, permiso: "disponibilidad" },
      { href: "/recordatorios", label: "Recordatorios", icon: BellRinging, permiso: "recordatorios" },
      { href: "/consentimientos", label: "Consentimientos", icon: PenNib, permiso: "plantillas" },
      { href: "/profesionales", label: "Profesionales", icon: Stethoscope, permiso: "profesionales" },
      { href: "/usuarios", label: "Usuarios", icon: Key, permiso: "usuarios" },
      { href: "/organizacion", label: "Organización", icon: Buildings, permiso: "organizacion" },
    ],
  },
  {
    titulo: "Ayuda",
    items: [{ href: "/ayuda", label: "Ayuda y soporte", icon: LifeBuoy, permiso: "guia" }],
  },
] as const;

export const PANTALLAS: { href: string; label: string; permiso: Permiso }[] = grupos.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label, permiso: i.permiso })));
