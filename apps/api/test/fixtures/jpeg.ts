// JPEG ficticios construidos por segmentos: estructura válida, sin imagen real.
export const segment = (marker: number, body: ArrayLike<number> = []) => {
  const data = Buffer.from(body);
  const length = data.length + 2;
  return Buffer.concat([Buffer.from([0xff, marker, length >> 8, length & 0xff]), data]);
};

export const SOI = Buffer.from([0xff, 0xd8]);
export const EOI = Buffer.from([0xff, 0xd9]);

export const app0 = (thumbnail: number[] = [0, 0]) =>
  segment(0xe0, [...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, ...thumbnail]);
export const dqt = () => segment(0xdb, [0, ...Array<number>(64).fill(1)]);
/** Una tabla de Huffman con un único símbolo. */
export const dht = () => segment(0xc4, [0, 1, ...Array<number>(15).fill(0), 0]);

export function sof({ width = 256, height = 256, marker = 0xc0, components = 1 } = {}) {
  const list = Array.from({ length: components }, (_, i) => [i + 1, 0x11, 0]).flat();
  return segment(marker, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, components, ...list]);
}

export const sos = () => segment(0xda, [1, 1, 0, 0, 63, 0]);

/** `scan` son los datos comprimidos, que el servidor no decodifica. */
export function jpeg({
  head = [app0(), dqt()],
  frame = [sof(), dht()],
  scan = [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56],
  tail = [] as Buffer[],
}: {
  head?: Buffer[];
  frame?: Buffer[];
  scan?: ArrayLike<number>;
  /** Entre los datos comprimidos y el final. */
  tail?: Buffer[];
} = {}): Buffer {
  return Buffer.concat([SOI, ...head, ...frame, sos(), Buffer.from(scan), ...tail, EOI]);
}
