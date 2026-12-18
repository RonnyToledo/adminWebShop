"use client";

import React, { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ChevronsUpDown, Loader2 } from "lucide-react";

// `value` identifica la propiedad del objeto, no su contenido.
export function InputStore({ name, object, value, action, type = "text" }) {
  const current = object?.[value];
  const inputValue = current ?? "";

  return (
    <Input
      id={name}
      value={inputValue}
      type={type}
      onChange={(event) => {
        const raw = event.target.value;
        const nextValue =
          type === "number" ? (raw === "" ? "" : Number(raw)) : raw;

        // El setter funcional evita escribir sobre una copia antigua del store.
        action((previous) => ({ ...previous, [value]: nextValue }));
      }}
    />
  );
}

export function SwitchStore({ name, title, funcion }) {
  return (
    <Switch
      id={`switch-${title}`}
      checked={name === true}
      onCheckedChange={(checked) =>
        funcion((previous) => ({ ...previous, [title]: checked === true }))
      }
    />
  );
}

export function SelectStore({
  array,
  placeholder,
  onSelectChange,
  value,
  show = "name",
  disabled = false,
  status,
  loading = false,
  className = "",
}) {
  const [openCategory, setOpenCategory] = useState(false);

  return (
    <Popover open={openCategory} onOpenChange={setOpenCategory}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={openCategory}
          disabled={disabled}
          className={cn(
            "w-full justify-between bg-transparent font-normal",
            !status && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">{status || placeholder}</span>
          {loading ? (
            <Loader2 className="ml-2 h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0">
        <Command>
          <CommandInput placeholder={placeholder} />
          <CommandList>
            <CommandEmpty>Sin resultados.</CommandEmpty>
            <CommandGroup>
              {array?.map((item, index) => {
                const label = typeof item === "object" ? item[show] : item;
                const selectedValue =
                  typeof item === "object" ? item[value] : item;

                return (
                  <CommandItem
                    key={`${String(selectedValue)}-${index}`}
                    value={String(label ?? "")}
                    onSelect={() => {
                      onSelectChange(selectedValue);
                      setOpenCategory(false);
                    }}
                  >
                    {label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
