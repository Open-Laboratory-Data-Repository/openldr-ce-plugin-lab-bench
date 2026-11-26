// HL7 v2 chapter 2.7 defines these delimiter escapes. The message declares its own separators.
function unescapeUnit(value, separator, encoding) {
  const [component, repetition, escape, subcomponent] = encoding;
  if (!escape) throw Error("Missing HL7 encoding characters.");
  const symbols = {
    F: separator,
    S: component,
    R: repetition,
    E: escape,
    T: subcomponent,
  };
  const parts = value.split(escape);
  if (parts.length % 2 !== 1) throw Error("Incomplete HL7 unit escape.");
  return parts
    .map((part, i) => {
      if (i % 2 === 0) return part;
      if (!Object.hasOwn(symbols, part))
        throw Error("Unsupported HL7 unit escape.");
      return symbols[part];
    })
    .join("");
}
// One final ORU order, matched to this specimen and catalog. Unsupported messages stay out of the draft.
export function readInstrument(source, row, schema, prior) {
  if (source.length > 1024 * 1024) throw Error("Result message exceeds 1 MB.");
  const lines = source
    .replace(/^\x0b/, "")
    .replace(/\x1c\r?$/, "")
    .split(/\r\n|\r|\n/)
    .filter(Boolean);
  const header = lines[0] || "",
    sep = header[3],
    component = header[4];
  if (!header.startsWith("MSH") || !sep || !component)
    throw Error("Choose an HL7 ORU result message.");
  const segments = lines.map((l) => l.split(sep)),
    msh = segments[0];
  if (
    msh[8]?.split(component).slice(0, 2).join("^") !== "ORU^R01" ||
    segments.filter((s) => s[0] === "MSH").length !== 1
  )
    throw Error("One ORU R01 message is required.");
  const orders = segments.filter((s) => s[0] === "OBR"),
    expected = new Set([row.accession, row.sample_label].filter(Boolean));
  if (orders.length !== 1 || !expected.has(orders[0][3]?.split(component)[0]))
    throw Error(
      "The filler order number must match this accession or specimen label.",
    );
  const testCode = orders[0][4]?.split(component)[0];
  if (
    !testCode ||
    ![schema.testCode, schema.loinc, row.test]
      .filter(Boolean)
      .includes(testCode)
  )
    throw Error("The OBR test does not match this catalog assay.");
  const answers = [...prior],
    updated = new Set();
  const observations = segments.filter((s) => s[0] === "OBX");
  if (
    !observations.length ||
    segments.indexOf(orders[0]) > segments.indexOf(observations[0])
  )
    throw Error("No observations after the order.");
  for (const o of observations) {
    if (o[11] !== "F")
      throw Error("Only final instrument observations can be imported.");
    const [code, , system] = (o[3] || "").split(component),
      matches = schema.fields
        .map((f, i) => ({ f, i }))
        .filter(({ f }) => f.code === code && f.system === system);
    if (matches.length !== 1)
      throw Error("Unmapped instrument parameter: " + code);
    const { f, i } = matches[0];
    if (updated.has(i)) throw Error("Duplicate instrument parameter: " + code);
    updated.add(i);
    const unit = unescapeUnit(o[6]?.split(component)[0] || "", sep, msh[1]),
      value = o[5];
    if ((f.unit || "") !== unit) throw Error("Units differ for " + f.label);
    if (!value || value.includes(msh[1][1]) || value.includes(msh[1][2]))
      throw Error("Unsupported empty, repeated or escaped result.");
    if (
      f.resultType === "numeric" &&
      o[2] === "NM" &&
      /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(value) &&
      Number.isFinite(Number(value))
    )
      answers[i] = value;
    else if (f.resultType === "text" && ["ST", "TX"].includes(o[2]))
      answers[i] = value;
    else throw Error("Unsupported result type for " + f.label);
  }
  return { answers, source: "HL7 " + (msh[9] || "ORU") };
}
