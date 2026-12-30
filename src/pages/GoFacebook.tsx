import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet";
import { useSocialLinks } from "@/hooks/useSocialLinks";
import { trackSocialClick } from "@/lib/trackSocial";

/** jobs.al/go/facebook?src=email&p=fb_box&e=<template>: counts the click, then opens the Facebook page. */
export default function GoFacebook() {
  const [params] = useSearchParams();
  const { social_facebook: fbUrl } = useSocialLinks();
  const done = useRef(false);

  useEffect(() => {
    if (!fbUrl || done.current || (window as any).__jobsalFbGo) return;
    done.current = true;
    (window as any).__jobsalFbGo = true;
    const go = () => window.location.replace(fbUrl);
    const timer = window.setTimeout(go, 1500);
    trackSocialClick({
      kind: "follow",
      source: params.get("src") === "email" ? "email" : "website",
      placement: params.get("p") || "link",
      email: params.get("e") || undefined,
    }).finally(() => { window.clearTimeout(timer); go(); });
  }, [fbUrl, params]);

  // No Facebook link saved in Admin > Settings: go home instead of waiting.
  useEffect(() => {
    const t = window.setTimeout(() => { if (!done.current) window.location.replace("/"); }, 4000);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <>
      <Helmet><meta name="robots" content="noindex, nofollow" /><title>Jobs.al në Facebook</title></Helmet>
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center text-sm text-muted-foreground">
        Duke hapur Jobs.al në Facebook… / Opening Jobs.al on Facebook…
      </div>
    </>
  );
}
