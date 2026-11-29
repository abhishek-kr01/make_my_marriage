import sharp from "sharp";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size } = await params;
  if (size !== "192" && size !== "512")
    return new Response(null, { status: 404 });
  const brand = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
    <rect width="48" height="48" fill="#722F43"/>
    <g transform="translate(8 8)" fill="none" stroke="#FAF8F5">
      <rect x="2" y="2" width="28" height="28" rx="7" stroke-width="1.6"/>
      <path d="M8 22V11.5L13.5 17L16 14.5M24 22V11.5L18.5 17L16 14.5" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="16" cy="10" r="1.25" fill="#FAF8F5" stroke="none"/>
    </g></svg>`;
  const output = await sharp(Buffer.from(brand))
    .resize(Number(size), Number(size))
    .png()
    .toBuffer();
  return new Response(new Uint8Array(output), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
