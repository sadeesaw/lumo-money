export function matchTemplate(template, message) {
  if (typeof template !== "string" || typeof message !== "string") return null;

  const parts = tokenize(template);
  const text = message.trim();

  if (!parts.length || !text) return null;

  const values = {};
  let cursor = 0;

  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];

    if (part.kind === "literal") {
      const found = indexOfIgnoreCase(text, part.value, cursor);

      if (found < 0) return null;
      if (index === 0 && found !== 0) return null;

      cursor = found + part.value.length;
      continue;
    }

    const nextLiteral = parts
      .slice(index + 1)
      .find((item) => item.kind === "literal");

    let end = text.length;

    if (nextLiteral) {
      end = indexOfIgnoreCase(text, nextLiteral.value, cursor);
      if (end < 0) return null;
    }

    const value = text.slice(cursor, end).trim();

    if (!value || Object.hasOwn(values, part.value)) return null;

    values[part.value] = value;
    cursor = end;
  }

  if (text.slice(cursor).trim()) return null;

  return values;
}

function tokenize(template) {
  const parts = [];
  let literal = "";

  for (let index = 0; index < template.length; index += 1) {
    const character = template[index];

    if (character === "{") {
      const closingIndex = template.indexOf("}", index + 1);
      if (closingIndex < 0) return [];

      const name = template.slice(index + 1, closingIndex).trim();
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)) return [];

      if (literal) parts.push({ kind: "literal", value: literal });
      parts.push({ kind: "field", value: name });
      literal = "";
      index = closingIndex;
    } else if (character === "}") {
      return [];
    } else {
      literal += character;
    }
  }

  if (literal) parts.push({ kind: "literal", value: literal });
  return parts;
}

function indexOfIgnoreCase(text, search, startIndex) {
  return text.toLowerCase().indexOf(search.toLowerCase(), startIndex);
}