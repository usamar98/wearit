// Remux the existing AAC track. Scribe accepts audio inputs and does not need
// the creator's video. No codec, filesystem, public bucket or additional API.
export async function speechAudio(bytes: Uint8Array) {
  const {
    BufferSource,
    BufferTarget,
    Conversion,
    Input,
    MP4,
    Mp4OutputFormat,
    Output,
  } = await import("mediabunny");
  const input = new Input({ source: new BufferSource(bytes), formats: [MP4] });
  try {
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const audio = await input.getPrimaryAudioTrack();
    if (!audio || (await audio.getCodec()) !== "aac") return null;
    const conversion = await Conversion.init({
      input,
      output,
      video: { discard: true },
      audio: (track) => ({ discard: track !== audio }),
    });
    if (!conversion.isValid) return null;
    await conversion.execute();
    const data = target.buffer;
    if (!data || data.byteLength > 1024 * 1024) return null;
    return "data:audio/mp4;base64," + Buffer.from(data).toString("base64");
  } finally {
    input.dispose();
  }
}
