import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Camera,
  Check,
  FlaskConical,
  Smartphone,
  Sparkles,
  Star,
} from "lucide-react";
import ApkDownloadQr from "@/shared/components/ApkDownloadQr";

const contactSheetFrames = [
  {
    frame: "01A",
    caption: "B&W & C-41 Darkroom",
    meta: "Enlargers · Fresh chemistry",
    image:
      "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=85",
  },
  {
    frame: "02A",
    caption: "Daylight Studio",
    meta: "Natural light · Cyclorama",
    image:
      "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=85",
  },
  {
    frame: "03A",
    caption: "Analog Gear",
    meta: "35mm · 120 · Scanners",
    image:
      "https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=900&q=85",
  },
  {
    frame: "04A",
    caption: "Film Workshops",
    meta: "Print nights · Community",
    image:
      "https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=900&q=85",
  },
];

const steps = [
  {
    code: "01",
    title: "Pick a space",
    text: "Browse darkrooms and studios near you with real photos, gear lists, and clear hourly rates.",
  },
  {
    code: "02",
    title: "Book your hours",
    text: "Choose an open time slot, add cameras or developing chemicals if you need them, and confirm in seconds.",
  },
  {
    code: "03",
    title: "Show up & create",
    text: "Everything is ready when you walk in. Shoot, develop your roll, and share your frames with fellow film lovers.",
  },
];

const hostPerks = [
  "List your darkroom, studio, or analog gear in minutes",
  "Set your own hourly rates, open slots, and service packages",
  "Track bookings, equipment, and earnings from one dashboard",
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#faf9f5] text-[#191c19]">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-[#e9eae4] bg-[#faf9f5]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/images/auth/logo.jpg"
              alt="Film Photo"
              width={40}
              height={40}
              className="h-9 w-9 rounded-lg border border-[#e3e5de] bg-white object-contain"
            />
            <span className="text-sm font-bold tracking-[0.18em] text-[#191c19]">
              FILM PHOTO
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-[#5c615a] md:flex">
            <Link href="#spaces" className="transition hover:text-[#191c19]">
              Spaces
            </Link>
            <Link href="#how-it-works" className="transition hover:text-[#191c19]">
              How it works
            </Link>
            <Link href="#get-the-app" className="transition hover:text-[#191c19]">
              Download App
            </Link>
            <Link href="#for-studios" className="transition hover:text-[#191c19]">
              For Studios
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-medium text-[#353a34] transition hover:bg-[#eef0ea]"
            >
              Sign in
            </Link>
            <Link
              href="#for-studios"
              className="hidden rounded-full bg-[#2e6b46] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#245738] sm:inline-flex"
            >
              For Space Owners
            </Link>
          </div>
        </div>
      </header>

      {/* Hero + Contact Sheet */}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-12 sm:px-8 sm:pt-16 lg:pb-24 lg:pt-20">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#d6e4d9] bg-[#eef6f0] px-3.5 py-1 text-xs font-semibold text-[#275c3c]">
            <Camera className="h-3.5 w-3.5" />
            For Film Photographers &amp; Analog Labs
          </span>

          <h1 className="mt-6 text-4xl font-bold tracking-[-0.04em] text-[#171a17] sm:text-6xl lg:text-[62px] lg:leading-[1.06]">
            Shoot film. Develop together.
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-[#585e56] sm:text-lg sm:leading-8">
            Book darkrooms, photography studios, and analog gear by the hour—all in one place for the film photography community.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="#get-the-app"
              className="inline-flex items-center gap-2 rounded-full bg-[#2e6b46] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(46,107,70,0.22)] transition hover:bg-[#245738]"
            >
              <Smartphone className="h-4 w-4" />
              Download the App
            </Link>
            <Link
              href="#for-studios"
              className="inline-flex items-center gap-2 rounded-full border border-[#d7dbd3] bg-white px-6 py-3.5 text-sm font-semibold text-[#1d211d] shadow-xs transition hover:border-[#b8c2b7] hover:bg-[#f4f6f2]"
            >
              For Space Owners
              <ArrowRight className="h-4 w-4 text-[#2e6b46]" />
            </Link>
          </div>
        </div>

        {/* 4-Frame Gallery Contact Sheet */}
        <div className="mt-14 rounded-3xl border border-[#e5e7e0] bg-white p-4 shadow-[0_20px_55px_rgba(23,26,23,0.06)] sm:p-5">
          <div className="mb-3.5 flex items-center justify-between px-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[#7c8279]">
            <span>35MM · 120 · CONTACT SHEET</span>
            <span className="hidden sm:inline">DARKROOMS · STUDIOS · GEAR · WORKSHOPS</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {contactSheetFrames.map((item) => (
              <div
                key={item.frame}
                className="group overflow-hidden rounded-2xl border border-[#eceee8] bg-[#fafaf7] p-2 transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(23,26,23,0.07)]"
              >
                <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[#eef0eb]">
                  <div
                    className="h-full w-full bg-cover bg-center transition duration-500 group-hover:scale-105"
                    style={{ backgroundImage: `url('${item.image}')` }}
                  />
                  <span className="absolute left-2.5 top-2.5 rounded-md bg-white/90 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#262b26] backdrop-blur-xs">
                    {item.frame}
                  </span>
                </div>
                <div className="px-1.5 pb-1 pt-3">
                  <p className="text-sm font-semibold text-[#191c19]">{item.caption}</p>
                  <p className="mt-0.5 text-xs text-[#6d736b]">{item.meta}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bento Showcase: What You Can Book */}
      <section id="spaces" className="border-t border-[#e9ebe5] bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2e6b46]">
              Made for analog shoots
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-[-0.03em] text-[#171a17] sm:text-4xl">
              Everything you need for your next roll.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 lg:grid-cols-12">
            {/* Large Primary Feature: Darkrooms */}
            <article className="group relative overflow-hidden rounded-3xl border border-[#e5e8e1] bg-[#f7f8f5] lg:col-span-7">
              <div className="relative h-[340px] overflow-hidden sm:h-[420px]">
                <div
                  className="h-full w-full bg-cover bg-center transition duration-700 group-hover:scale-105"
                  style={{
                    backgroundImage:
                      "linear-gradient(180deg, rgba(20,23,20,0.04) 35%, rgba(20,23,20,0.74) 100%), url('https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=85')",
                  }}
                />
                <div className="absolute left-5 top-5 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#191c19] shadow-sm">
                  <Star className="h-3.5 w-3.5 fill-[#d48a29] text-[#d48a29]" />
                  Popular for B&amp;W &amp; C-41
                </div>
                <div className="absolute inset-x-6 bottom-6 text-white">
                  <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">
                    Analog Darkrooms
                  </h3>
                  <p className="mt-2 max-w-md text-sm text-white/85">
                    Develop B&amp;W or color film with enlargers, safelights, and fresh chemistry ready when you arrive.
                  </p>
                </div>
              </div>
            </article>

            {/* Right Stacked Bento Column */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              {/* Top: Photography Studios */}
              <article className="group relative overflow-hidden rounded-3xl border border-[#e5e8e1] bg-[#f7f8f5]">
                <div className="relative h-[220px] overflow-hidden">
                  <div
                    className="h-full w-full bg-cover bg-center transition duration-700 group-hover:scale-105"
                    style={{
                      backgroundImage:
                        "linear-gradient(180deg, rgba(20,23,20,0.04) 30%, rgba(20,23,20,0.72) 100%), url('https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1000&q=85')",
                    }}
                  />
                  <div className="absolute inset-x-5 bottom-5 text-white">
                    <h3 className="text-xl font-bold">Photography Studios</h3>
                    <p className="mt-1 text-xs text-white/85">
                      Sunlit rooms, cycloramas, and studio lighting ready for portraits and lookbooks.
                    </p>
                  </div>
                </div>
              </article>

              {/* Bottom: 2 Crisp Specialty Tiles */}
              <div className="grid flex-1 gap-5 sm:grid-cols-2">
                <div className="flex flex-col justify-between rounded-3xl border border-[#e5e8e1] bg-[#f6f8f4] p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#2e6b46] shadow-xs">
                    <FlaskConical className="h-5 w-5" />
                  </div>
                  <div className="mt-4">
                    <h3 className="text-base font-bold text-[#191c19]">Gear &amp; Chemistry</h3>
                    <p className="mt-1 text-xs leading-5 text-[#5f655d]">
                      Add cameras, lenses, scanners, and developing chemicals right to your booking.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-3xl border border-[#efe2c8] bg-[#fdf9f0] p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#b5731a] shadow-xs">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div className="mt-4">
                    <h3 className="text-base font-bold text-[#191c19]">AI Film Tools</h3>
                    <p className="mt-1 text-xs leading-5 text-[#665f52]">
                      Restore old prints, enhance scanned negatives, and get instant darkroom tips.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simple 3-Step Story */}
      <section
        id="how-it-works"
        className="border-y border-[#e7e8e2] bg-[#f4f4ef] py-20"
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-lg">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2e6b46]">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-[-0.03em] text-[#171a17] sm:text-4xl">
              Book a darkroom in minutes.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <div
                key={step.code}
                className="rounded-2xl border border-[#e3e5de] bg-white p-6"
              >
                <span className="font-mono text-xs font-semibold tracking-[0.18em] text-[#2e6b46]">
                  {step.code}
                </span>
                <h3 className="mt-3 text-lg font-bold text-[#171a17]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#5c625a]">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Dual User Doors: Download App + Host a Space */}
      <section id="get-the-app" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Get the App (Photographers) */}
          <div className="flex flex-col justify-between rounded-3xl border border-[#e3e6df] bg-white p-8 shadow-[0_12px_34px_rgba(23,26,23,0.04)] sm:p-10">
            <div>
              <span className="inline-flex rounded-full bg-[#f2f4ef] px-3 py-1 text-xs font-semibold text-[#474e45]">
                Android App
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight text-[#171a17] sm:text-3xl">
                Take Film Photo everywhere you shoot.
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#5c625a]">
                Find nearby darkrooms and studios, book open hours, join local workshops, and connect with other film photographers right from your phone.
              </p>
            </div>

            <div className="mt-8 flex flex-col items-center gap-5 rounded-2xl border border-[#e7eae3] bg-[#fafaf7] p-5 sm:flex-row">
              <div className="rounded-xl border border-[#e3e6df] bg-white p-3 shadow-xs">
                <ApkDownloadQr size={132} />
              </div>
              <div className="text-center sm:text-left">
                <p className="text-sm font-bold text-[#171a17]">Scan to Download</p>
                <p className="mt-1 text-xs leading-5 text-[#666d64]">
                  Point your Android camera at the QR code to install the app directly.
                </p>
              </div>
            </div>
          </div>

          {/* Host on Film Photo (Studio & Darkroom Owners) */}
          <div
            id="for-studios"
            className="flex flex-col justify-between rounded-3xl bg-[#2e6b46] p-8 text-white shadow-[0_16px_40px_rgba(46,107,70,0.2)] sm:p-10"
          >
            <div>
              <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#e6f4ea]">
                For Darkroom &amp; Studio Owners
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Share your space with local film photographers.
              </h2>
              <p className="mt-3 text-sm leading-6 text-white/80">
                Have a darkroom, studio, or analog gear sitting idle? Turn open hours into steady bookings on your own schedule.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-white/95">
                {hostPerks.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-white text-[#2e6b46]">
                      <Check className="h-3 w-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 space-y-3 border-t border-white/15 pt-6">
              <Link
                href="/login"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-[#1f4d31] shadow-sm transition hover:bg-[#f2f7f3]"
              >
                Sign in to provider workspace
              </Link>
              <p className="text-center text-xs leading-5 text-white/80">
                Provider and user accounts are created through a separate process. Sign in here after your account is ready.
                <br />
                <Link
                  href="/login"
                  className="font-semibold text-white underline underline-offset-4 hover:text-[#d8eadc]"
                >
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#e6e8e1] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-[#61675f] sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Image
              src="/images/auth/logo.jpg"
              alt="Film Photo"
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg border border-[#e3e6df] bg-white object-contain"
            />
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-[#171a17]">
                FILM PHOTO
              </p>
              <p className="text-xs text-[#6d736b]">
                © 2026 Film Photo. Darkrooms, studios &amp; community for film photographers.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <Link href="#spaces" className="transition hover:text-[#171a17]">
              Spaces
            </Link>
            <Link href="#how-it-works" className="transition hover:text-[#171a17]">
              How it works
            </Link>
            <Link href="#get-the-app" className="transition hover:text-[#171a17]">
              Download App
            </Link>
            <Link href="#for-studios" className="transition hover:text-[#171a17]">
              For Space Owners
            </Link>
            <Link href="/login" className="transition hover:text-[#171a17]">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
