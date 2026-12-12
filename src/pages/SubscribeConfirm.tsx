import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Link } from "@/lib/router";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";

export default function SubscribeConfirm() {
  const { search } = useLocation();
  const { L } = useLanguage();
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    const token = new URLSearchParams(search).get("token");
    if (!token) { setStatus("error"); return; }
    (async () => {
      const { data, error } = await supabase.functions.invoke("subscribe", { body: { action: "confirm", token } });
      setStatus(!error && data?.found ? "ok" : "error");
    })();
  }, [search]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navigation />
      <main className="flex flex-1 items-center justify-center px-4 py-24">
        <div className="flex max-w-md flex-col items-center gap-4 text-center">
          {status === "loading" && <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />}
          {status === "ok" && <CheckCircle2 className="h-12 w-12 text-brand-green" />}
          {status === "error" && <XCircle className="h-12 w-12 text-destructive" />}
          <h1 className="font-display text-2xl font-bold">
            {status === "loading" && L("Duke konfirmuar…", "Confirming…")}
            {status === "ok" && L("Abonimi u konfirmua!", "Subscription confirmed!")}
            {status === "error" && L("Lidhja nuk është e vlefshme", "This link isn't valid")}
          </h1>
          <p className="text-muted-foreground">
            {status === "ok" && L("Tani do të merrni email-in tonë javor me punë të reja.", "You'll now receive our weekly new-jobs email.")}
            {status === "error" && L("Lidhja mund të ketë skaduar ose të jetë përdorur tashmë.", "The link may have expired or already been used.")}
          </p>
          <Link to="/jobs" className="font-semibold text-brand-red hover:underline">
            {L("Shiko punët e fundit", "Browse the latest jobs")}
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
