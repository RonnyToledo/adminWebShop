"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Camera } from "lucide-react";

export function ImageUpload({ onImageSelect, variant = "avatar" }) {
  const inputRef = useRef(null);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onImageSelect(file);
    }
    // Permite volver a elegir el mismo archivo
    e.target.value = "";
  };

  return (
    <>
      <input
        type="file"
        ref={inputRef}
        onChange={handleImageChange}
        accept="image/*"
        className="hidden"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={`group relative overflow-hidden rounded-full ${
          variant === "cover"
            ? "h-8 w-8 text-white hover:bg-white/20 hover:text-white"
            : "h-full w-full"
        }`}
        onClick={() => inputRef.current?.click()}
      >
        <Camera className="h-4 w-4" />
        <span className="sr-only">Cambiar imagen</span>
      </Button>
    </>
  );
}
