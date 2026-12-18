import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowDownToLine, Loader2 } from "lucide-react";
import { useQRCode } from "next-qrcode";
import { toast } from "sonner";
import { storefrontUrl } from "@/lib/storefront";

export default function QrCode({ value2, name }) {
  const { Image } = useQRCode();
  const [downloading, setDownloading] = useState(false);
  const svgRef = useRef(null);
  const url = storefrontUrl(value2);

  const downloadQRCode = () => {
    const img = svgRef?.current?.querySelector("img, canvas");
    if (!img) {
      toast.error("El código QR aún no está listo");
      return;
    }
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      // Descargar la imagen como JPEG
      const jpegUrl = canvas.toDataURL("image/jpeg");
      const downloadLink = document.createElement("a");
      downloadLink.href = jpegUrl;
      downloadLink.download = `${name || "tienda"}.jpg`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
    } catch (error) {
      console.error("No se pudo descargar el QR:", error);
      toast.error("No se pudo descargar el QR");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div
        ref={svgRef}
        className="rounded-xl border border-border bg-white p-3 shadow-none"
      >
        <Image
          text={url}
          alt={`Código QR de la tienda ${name ?? ""}`}
          options={{
            type: "image/jpeg",
            quality: 0.3,
            errorCorrectionLevel: "M",
            margin: 3,
            scale: 4,
            width: 200,
            color: {
              dark: "010101",
              light: "#FFFFFF",
            },
          }}
        />
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={downloadQRCode}
        disabled={downloading}
        className="min-h-10 rounded-xl"
      >
        {downloading ? (
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        ) : (
          <ArrowDownToLine className="mr-2 size-4" aria-hidden="true" />
        )}
        {downloading ? "Descargando…" : "Descargar QR"}
      </Button>
    </div>
  );
}
