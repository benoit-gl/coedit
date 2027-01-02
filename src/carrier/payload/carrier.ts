import type { PayloadOrigin as QualificationOrigin } from "../../domain/index.js";
export type {
  PayloadOrigin as QualificationOrigin,
  PayloadOriginKind as QualificationOriginKind,
  AttributedSpan as QualificationTextSpan,
  InlinePayload as QualificationPayloadSnapshot,
} from "../../domain/index.js";
/** Validated syntax for dispatch. Original spelling remains on the payload. */
export interface ParsedMediaType {
  /** ASCII-normalized type. */
  readonly type: string;
  /** ASCII-normalized subtype. */
  readonly subtype: string;
  /** Normalized names mapped to the original token or quoted value. */
  readonly parameters: ReadonlyMap<string, string>;
}

/** Returns whether a Media Type selects the initial fine-grained text capability. */
export function isQualificationFineGrainedMediaType(
  mediaType: string,
): boolean {
  const parsed = parseMediaType(mediaType);
  return (
    (parsed.type === "text" && parsed.subtype === "plain") ||
    (parsed.type === "text" && parsed.subtype === "markdown")
  );
}

/** Validates a UTF-16 offset against one native ECMAScript string. */
export function assertTextOffset(offset: number, text: string): void {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > text.length) {
    throw new RangeError("Text offset is outside the current native string.");
  }
}

/** Validates an ordered UTF-16 range against one native ECMAScript string. */
export function assertTextRange(
  start: number,
  end: number,
  text: string,
): void {
  assertTextOffset(start, text);
  assertTextOffset(end, text);
  if (start > end) {
    throw new RangeError("Text range start must not follow its end.");
  }
}

/** Validates protected Origin metadata before it enters a native carrier. */
export function assertQualificationOrigin(origin: QualificationOrigin): void {
  if (
    typeof origin.id !== "string" ||
    !["human", "imported", "automation", "ai", "unknown"].includes(origin.kind)
  ) {
    throw new TypeError("Qualification Origin is invalid.");
  }
}

/** Validates and serializes one Origin without caller-controlled JSON hooks. */
export function encodeQualificationOrigin(origin: QualificationOrigin): string {
  const id = origin.id;
  const kind = origin.kind;
  assertQualificationOrigin({ id, kind });
  return JSON.stringify({ id, kind });
}

/** Consume the entire supplied value or fail before capability matching. */
export function parseMediaType(mediaType: string): ParsedMediaType {
  if (typeof mediaType !== "string")
    throw new TypeError("Media Type must be a string.");
  let index = 0;
  const type = readRestrictedName(
    mediaType,
    () => index,
    (value) => {
      index = value;
    },
  );
  expect(mediaType, index, "/");
  index += 1;
  const subtype = readRestrictedName(
    mediaType,
    () => index,
    (value) => {
      index = value;
    },
  );
  const parameters = new Map<string, string>();

  while (index < mediaType.length) {
    consumeOptionalWhitespace(
      mediaType,
      () => index,
      (value) => {
        index = value;
      },
    );
    expect(mediaType, index, ";");
    index += 1;
    consumeOptionalWhitespace(
      mediaType,
      () => index,
      (value) => {
        index = value;
      },
    );
    const name = readRestrictedName(
      mediaType,
      () => index,
      (value) => {
        index = value;
      },
    ).toLowerCase();
    expect(mediaType, index, "=");
    index += 1;
    const value = readParameterValue(
      mediaType,
      () => index,
      (nextIndex) => {
        index = nextIndex;
      },
    );
    if (parameters.has(name)) {
      throw new TypeError("Media Type parameter names must be unique.");
    }
    parameters.set(name, value);
  }

  return {
    type: type.toLowerCase(),
    subtype: subtype.toLowerCase(),
    parameters,
  };
}

function readRestrictedName(
  source: string,
  getIndex: () => number,
  setIndex: (index: number) => void,
): string {
  const start = getIndex();
  let index = start;
  if (!isAsciiAlphanumeric(source[index])) {
    throw new TypeError(
      "Media Type names must use RFC 6838 restricted-name syntax.",
    );
  }
  index += 1;
  while (index < source.length && isRestrictedNameCharacter(source[index])) {
    index += 1;
  }
  if (index - start > 127) {
    throw new TypeError("Media Type names exceed the RFC 6838 length limit.");
  }
  setIndex(index);
  return source.slice(start, index);
}

function readParameterValue(
  source: string,
  getIndex: () => number,
  setIndex: (index: number) => void,
): string {
  let index = getIndex();
  const start = index;
  if (source[index] === '"') {
    index += 1;
    while (index < source.length && source[index] !== '"') {
      const code = source.charCodeAt(index);
      if (source[index] === "\\") {
        index += 1;
        if (!isQuotedPairCharacter(source.charCodeAt(index))) {
          throw new TypeError("Media Type quoted-string escape is invalid.");
        }
      } else if (!isQuotedTextCharacter(code)) {
        throw new TypeError("Media Type quoted-string is invalid.");
      }
      index += 1;
    }
    if (source[index] !== '"') {
      throw new TypeError("Media Type quoted-string is unterminated.");
    }
    index += 1;
  } else {
    while (index < source.length && isTokenCharacter(source[index])) {
      index += 1;
    }
    if (index === start) {
      throw new TypeError("Media Type parameter value is invalid.");
    }
  }
  setIndex(index);
  return source.slice(start, index);
}

function consumeOptionalWhitespace(
  source: string,
  getIndex: () => number,
  setIndex: (index: number) => void,
): void {
  let index = getIndex();
  while (source[index] === " " || source[index] === "\t") {
    index += 1;
  }
  setIndex(index);
}

function expect(source: string, index: number, expected: string): void {
  if (source[index] !== expected) {
    throw new TypeError(
      `Media Type must contain '${expected}' in the required position.`,
    );
  }
}

function isAsciiAlphanumeric(value: string | undefined): boolean {
  return value !== undefined && /^[A-Za-z0-9]$/u.test(value);
}

function isRestrictedNameCharacter(value: string | undefined): boolean {
  return value !== undefined && /^[A-Za-z0-9!#$&^_.+-]$/u.test(value);
}

function isTokenCharacter(value: string | undefined): boolean {
  return value !== undefined && /^[!#$%&'*+\-.^_`|~A-Za-z0-9]$/u.test(value);
}

function isQuotedTextCharacter(code: number): boolean {
  return (
    code === 9 ||
    code === 32 ||
    code === 33 ||
    (code >= 35 && code <= 91) ||
    (code >= 93 && code <= 126) ||
    (code >= 128 && code <= 255)
  );
}

function isQuotedPairCharacter(code: number): boolean {
  return (
    code === 9 ||
    code === 32 ||
    (code >= 33 && code <= 126) ||
    (code >= 128 && code <= 255)
  );
}
