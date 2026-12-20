import { NextRequest, NextResponse } from "next/server";

function isAllowedImageHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();

  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (apiUrl) {
    try {
      const apiHost = new URL(apiUrl).hostname.toLowerCase();
      if (lower === apiHost) return true;
    } catch {
      // Ignore malformed env URL
    }
  }

  return (
    lower.endsWith(".azurewebsites.net") ||
    lower.endsWith(".blob.core.windows.net") ||
    lower === "res.cloudinary.com" ||
    lower === "images.unsplash.com"
  );
}

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url")?.trim();
  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url parameter." }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid image URL." }, { status: 400 });
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return NextResponse.json({ error: "Unsupported protocol." }, { status: 400 });
  }

  if (!isAllowedImageHost(parsed.hostname)) {
    return NextResponse.json(
      { error: `Image host "${parsed.hostname}" is not allowed.` },
      { status: 403 },
    );
  }

  try {
    const upstream = await fetch(parsed.toString(), { cache: "no-store" });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}.` },
        { status: 502 },
      );
    }

    const contentType = upstream.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      return NextResponse.json(
        { error: "Upstream response is not an image." },
        { status: 415 },
      );
    }

    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch image from upstream." },
      { status: 502 },
    );
  }
}
