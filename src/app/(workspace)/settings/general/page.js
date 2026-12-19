import ConfigurationView from "@/components/Chadcn-components/Settings/ConfigurationView";
export const metadata = {
  title: "Identidad de la tienda | RouAdmin",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <ConfigurationView view="general" />;
}
