export function keywordCluster(path: string) {
  if (/try-on|fitting-room/.test(path)) return "Virtual try-on";
  if (/picture|screenshot/.test(path)) return "Fashion image search";
  if (/christmas|holiday|new-years|winter-wedding|occasions/.test(path))
    return "Occasion outfits";
  if (
    /budget|under-|luxury|designer|prices|price-comparison|^\/outfits$/.test(
      path,
    )
  )
    return "Budget shopping";
  if (/style|stylist|generator/.test(path)) return "Fashion styles";
  if (path.startsWith("/guides")) return "Fashion guides";
  return "Brand and navigation";
}
