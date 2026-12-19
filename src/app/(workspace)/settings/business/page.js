import ConfigurationView from "@/components/Chadcn-components/Settings/ConfigurationView";
export const metadata = {
  title: "Datos del negocio | RouAdmin",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <ConfigurationView view="business" />;
}
