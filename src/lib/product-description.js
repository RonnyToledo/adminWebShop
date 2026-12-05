export function matchesProductDescription(description, infoSections) {
  const text = String(description ?? "").trim();
  if (!text || !Array.isArray(infoSections)) return false;

  const sectionText = infoSections.find(
    (section) => section?.id === "description",
  )?.content;
  return Boolean(sectionText && text === String(sectionText).trim());
}
