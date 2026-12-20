import {
  BookIcon,
  Building2,
  CalendarClock,
  CreditCard,
  FileText,
  GroupIcon,
  ListChecks,
  MessageSquare,
  Palette,
  Truck,
  UserRound,
} from "lucide-react";
import { MdGroup, MdNotifications, MdSupportAgent } from "react-icons/md";

export const groups = [
  {
    title: "Tienda",
    description: "La información y las reglas con las que opera tu negocio.",
    items: [
      {
        href: "/settings/general",
        title: "Identidad",
        detail: "Nombre, presentación, logo y portada",
        icon: UserRound,
      },
      {
        href: "/settings/business",
        title: "Datos del negocio",
        detail: "Contacto, ubicación y modalidades",
        icon: Building2,
      },
      {
        href: "/settings/schedule",
        title: "Horarios",
        detail: "Días y turnos de atención",
        icon: CalendarClock,
      },
      {
        href: "/settings/delivery",
        title: "Envíos",
        detail: "Cobertura y tarifas de entrega",
        icon: Truck,
      },
    ],
  },
  {
    title: "Planes y pagos",
    description:
      "Opciones de suscripción, tarifas y métodos de pago para tu tienda.",
    items: [
      {
        href: "/settings/billing/plans",
        title: "Planes y precios",
        detail: "Opciones de suscripción y tarifas",
        icon: ListChecks,
      },
      {
        href: "/settings/payments",
        title: "Pagos y monedas",
        detail: "Moneda principal y tasas",
        icon: CreditCard,
      },
    ],
  },
  {
    title: "Cuenta y ayuda",
    description: "Guias para navegacion y uso de Rouadmin",
    items: [
      {
        href: "/settings/team",
        title: "Miembros",
        detail: "Equipo de trabajo del servicio",
        icon: MdGroup,
      },
      {
        href: "/settings/account/feedback",
        title: "Mi opinión",
        detail: "Opinion sobre la plataforma",
        icon: GroupIcon,
      },
      {
        href: "/settings/help/guide",
        title: "Guía",
        detail: "Guia manual del uso de la tienda",
        icon: BookIcon,
      },
      {
        href: "/settings/help/rouai",
        title: "RouAI",
        detail: "Agente de asistencia de las funciones de RouAdmin",
        icon: MdSupportAgent,
      },
    ],
  },
  {
    title: "Experiencia de la tienda",
    description:
      "La forma en que tus clientes descubren e interactúan con la tienda.",
    items: [
      {
        href: "/settings/theme",
        title: "Apariencia",
        detail: "Colores, catálogo y presentación",
        icon: Palette,
      },
      {
        href: "/settings/notifications",
        title: "Notificaciones",
        detail: "Avisos sobre actividad de tu megocio",
        icon: MdNotifications,
      },
      {
        href: "/settings/social",
        title: "Redes y contacto",
        detail: "Canales de comunicación públicos",
        icon: MessageSquare,
      },
    ],
  },
  {
    title: "Legal y privacidad",
    description: "Documentos legales y condiciones de uso de RouMenu.",
    items: [
      {
        href: "/settings/legal",
        title: "Centro legal",
        detail: "Privacidad y condiciones del servicio",
        icon: FileText,
      },
    ],
  },
];
