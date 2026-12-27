import { citySlug, cityName, categorySlug } from "@/lib/seoSlugs";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { Link, Navigate } from "@/lib/router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Briefcase, MapPin, Building2, Clock, Banknote, Search, ArrowRight, Users, Home, Car } from "lucide-react";
import Navigation from "@/components/Navigation";
import { useLanguage } from "@/contexts/LanguageContext";

const CITY_DATA: Record<string, {
  title: { sq: string; en: string };
  description: { sq: string; en: string };
  population: string;
  avgSalary: string;
  topIndustries: string[];
  costOfLiving: string;
  commute: string;
}> = {
  tirana: {
    title: { sq: "Punë në Tiranë", en: "Jobs in Tirana" },
    description: { 
      sq: "Kryeqyteti dhe qyteti më i madh i Shqipërisë. Shtëpia e shumicës së selive korporative, startup-eve teknologjike dhe kompanive ndërkombëtare.",
      en: "Albania's capital and largest city. Home to most corporate headquarters, tech startups, and international companies."
    },
    population: "900,000+",
    avgSalary: "€600 - €1,500/month",
    topIndustries: ["Technology", "Finance", "Marketing", "Consulting"],
    costOfLiving: "€800-1,200/month",
    commute: "20-40 min"
  },
  durres: {
    title: { sq: "Punë në Durrës", en: "Jobs in Durres" },
    description: {
      sq: "Qyteti kryesor portual i Shqipërisë dhe qendra e dytë urbane më e madhe. I fortë në logjistikë, turizëm dhe prodhim.",
      en: "Albania's main port city and second largest urban center. Strong in logistics, tourism, and manufacturing."
    },
    population: "200,000+",
    avgSalary: "€450 - €1,200/month",
    topIndustries: ["Logistics", "Tourism", "Manufacturing", "Retail"],
    costOfLiving: "€600-900/month",
    commute: "15-30 min"
  },
  vlore: {
    title: { sq: "Punë në Vlorë", en: "Jobs in Vlore" },
    description: {
      sq: "Qytet bregdetar me sektorë turizmi dhe shërbimesh në rritje. Destinacion popullor për karriera në hoteleri.",
      en: "Coastal city with growing tourism and service sectors. Popular destination for hospitality careers."
    },
    population: "130,000+",
    avgSalary: "€400 - €1,000/month",
    topIndustries: ["Tourism", "Hospitality", "Retail", "Healthcare"],
    costOfLiving: "€500-800/month",
    commute: "10-20 min"
  },
  shkoder: {
    title: { sq: "Punë në Shkodër", en: "Jobs in Shkoder" },
    description: {
      sq: "Qytet historik verior me sektor biznesi në rritje. I njohur për arsimin dhe industritë kulturore.",
      en: "Historic northern city with growing business sector. Known for education and cultural industries."
    },
    population: "140,000+",
    avgSalary: "€400 - €900/month",
    topIndustries: ["Education", "Manufacturing", "Agriculture", "Tourism"],
    costOfLiving: "€450-700/month",
    commute: "10-25 min"
  },
  elbasan: {
    title: { sq: "Punë në Elbasan", en: "Jobs in Elbasan" },
    description: {
      sq: "Qendër industriale në Shqipërinë qendrore. Prezencë e fortë e sektorit të prodhimit dhe arsimit.",
      en: "Industrial hub in central Albania. Strong manufacturing and education sector presence."
    },
    population: "140,000+",
    avgSalary: "€400 - €900/month",
    topIndustries: ["Manufacturing", "Education", "Healthcare", "Construction"],
    costOfLiving: "€450-700/month",
    commute: "10-20 min"
  },
  korce: {
    title: { sq: "Punë në Korçë", en: "Jobs in Korce" },
    description: {
      sq: "Qytet i Shqipërisë lindore i njohur për kulturën. Sektorë shërbimesh dhe turizmi në rritje.",
      en: "Eastern Albanian city known for culture. Growing service and tourism sectors."
    },
    population: "75,000+",
    avgSalary: "€380 - €850/month",
    topIndustries: ["Tourism", "Agriculture", "Manufacturing", "Education"],
    costOfLiving: "€400-650/month",
    commute: "10-15 min"
  },
  fier: {
    title: { sq: "Punë në Fier", en: "Jobs in Fier" },
    description: {
      sq: "Qytet industrial me rafineri nafte dhe bujqësi. Qendër kryesore ekonomike në jugperëndim të Shqipërisë.",
      en: "Industrial city with oil refineries and agriculture. Key economic center in southwestern Albania."
    },
    population: "120,000+",
    avgSalary: "€400 - €950/month",
    topIndustries: ["Oil & Gas", "Agriculture", "Manufacturing", "Retail"],
    costOfLiving: "€450-700/month",
    commute: "10-20 min"
  },
  berat: {
    title: { sq: "Punë në Berat", en: "Jobs in Berat" },
    description: {
      sq: "Qytet i Trashëgimisë Botërore të UNESCO. Industri turizmi në rritje dhe zejtari tradicionale.",
      en: "UNESCO World Heritage city. Growing tourism industry and traditional crafts."
    },
    population: "60,000+",
    avgSalary: "€350 - €800/month",
    topIndustries: ["Tourism", "Hospitality", "Agriculture", "Crafts"],
    costOfLiving: "€400-600/month",
    commute: "10-15 min"
  },
  lushnje: {
    title: { sq: "Punë në Lushnjë", en: "Jobs in Lushnje" },
    description: {
      sq: "Qendër bujqësore në ultësirën perëndimore. E njohur për prodhimin agrar.",
      en: "Agricultural center in the western lowlands. Known for farming production."
    },
    population: "80,000+",
    avgSalary: "€350 - €800/month",
    topIndustries: ["Agriculture", "Retail", "Manufacturing"],
    costOfLiving: "€400-600/month",
    commute: "10-15 min"
  },
  pogradec: {
    title: { sq: "Punë në Pogradec", en: "Jobs in Pogradec" },
    description: {
      sq: "Qytet buzë Liqenit të Ohrit. Turizëm dhe peshkim.",
      en: "City on Lake Ohrid. Tourism and fishing."
    },
    population: "40,000+",
    avgSalary: "€350 - €750/month",
    topIndustries: ["Tourism", "Fishing", "Retail"],
    costOfLiving: "€400-550/month",
    commute: "10 min"
  },
  kavaje: {
    title: { sq: "Punë në Kavajë", en: "Jobs in Kavaje" },
    description: {
      sq: "Qytet bregdetar pranë Tiranës. Turizëm dhe tregti.",
      en: "Coastal city near Tirana. Tourism and commerce."
    },
    population: "50,000+",
    avgSalary: "€380 - €850/month",
    topIndustries: ["Tourism", "Retail", "Agriculture"],
    costOfLiving: "€450-650/month",
    commute: "15 min"
  },
  gjirokaster: {
    title: { sq: "Punë në Gjirokastër", en: "Jobs in Gjirokaster" },
    description: {
      sq: "Qytet i Trashëgimisë Botërore UNESCO në jug. Kulturë dhe turizëm.",
      en: "UNESCO World Heritage city in the south. Culture and tourism."
    },
    population: "40,000+",
    avgSalary: "€350 - €750/month",
    topIndustries: ["Tourism", "Education", "Crafts"],
    costOfLiving: "€400-550/month",
    commute: "10 min"
  },
  sarande: {
    title: { sq: "Punë në Sarandë", en: "Jobs in Sarande" },
    description: {
      sq: "Resort bregdetar në Rivierën Shqiptare. Turizëm dhe hoteleri.",
      en: "Coastal resort on the Albanian Riviera. Tourism and hospitality."
    },
    population: "35,000+",
    avgSalary: "€400 - €1,000/month",
    topIndustries: ["Tourism", "Hospitality", "Retail"],
    costOfLiving: "€500-800/month",
    commute: "10 min"
  },
  lezhe: {
    title: { sq: "Punë në Lezhë", en: "Jobs in Lezhe" },
    description: {
      sq: "Qytet historik në veri. Bujqësi dhe tregti.",
      en: "Historic city in the north. Agriculture and commerce."
    },
    population: "65,000+",
    avgSalary: "€380 - €850/month",
    topIndustries: ["Agriculture", "Manufacturing", "Retail"],
    costOfLiving: "€400-600/month",
    commute: "10-15 min"
  },
  kukes: {
    title: { sq: "Punë në Kukës", en: "Jobs in Kukes" },
    description: {
      sq: "Qytet malor në verilindje. Miniera dhe bujqësi.",
      en: "Mountain city in the northeast. Mining and agriculture."
    },
    population: "45,000+",
    avgSalary: "€350 - €700/month",
    topIndustries: ["Mining", "Agriculture", "Construction"],
    costOfLiving: "€350-500/month",
    commute: "10 min"
  },
  remote: {
    title: { sq: "Punë nga Shtëpia", en: "Remote Work" },
    description: {
      sq: "Mundësi pune në distancë nga kudo në Shqipëri. Teknologji, marketing dhe më shumë.",
      en: "Remote work opportunities from anywhere in Albania. Technology, marketing, and more."
    },
    population: "N/A",
    avgSalary: "€500 - €2,500/month",
    topIndustries: ["Technology", "Marketing", "Design", "Customer Service"],
    costOfLiving: "Varies",
    commute: "0 min"
  }
};

export default function JobsByLocation() {
  const { city: param } = useParams<{ city: string }>();
  const slug = citySlug(param);
  const city = slug ? cityName(slug) : "";
  const { language } = useLanguage();
  const [searchTerm, setSearchTerm] = useState("");

  const cityKey = slug || "";
  const cityInfo = CITY_DATA[cityKey] || {
    title: { sq: `Punë në ${city}`, en: `Jobs in ${city}` },
    description: { sq: `Gjej mundësi punësimi në ${city}, Shqipëri.`, en: `Find job opportunities in ${city}, Albania.` },
    population: "N/A",
    avgSalary: "Varies",
    topIndustries: [],
    costOfLiving: "N/A",
    commute: "N/A"
  };

  const { data: jobs, isLoading } = useQuery({
    queryKey: ["jobs-by-location", city],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("jobs_public")
        .select(`*, companies:companies_public(name, logo_url, location)`)
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return (data || []).filter((j: any) => citySlug(j.location) === slug);
    },
    enabled: !!slug
  });

  const { data: topCompanies } = useQuery({
    queryKey: ["companies-by-location", city],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies_public")
        .select("id, name, slug, logo_url, industry, location")
        .not("location", "is", null);
      return (data || []).filter((c: any) => citySlug(c.location) === slug).slice(0, 5);
    },
    enabled: !!city
  });

  const filteredJobs = jobs?.filter(job =>
    job.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    job.companies?.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const formatSalary = (min: number | null, max: number | null, currency: string) => {
    if (!min && !max) return language === 'sq' ? "E negociueshme" : "Negotiable";
    if (min && max) return `${currency}${min.toLocaleString()} - ${currency}${max.toLocaleString()}`;
    if (min) return `From ${currency}${min.toLocaleString()}`;
    return `Up to ${currency}${max?.toLocaleString()}`;
  };

  const capitalizedCity = city;

  if (!slug) return <Navigate to="/jobs" replace />;
  if (param !== slug) return <Navigate to={`/jobs/location/${slug}`} replace />;

  return (
    <>
      <Helmet>
        {!isLoading && !jobs?.length && <meta name="robots" content="noindex, follow" />}
        <title>{`${cityInfo.title[language]}: ${language === 'sq' ? 'Vende Pune' : 'Job Openings & Vacancies'} | Jobs.al`}</title>
        <meta name="description" content={`${cityInfo.description[language]} ${language === 'sq' ? 'Shfleto' : 'Browse'} ${jobs?.length || 0}+ ${language === 'sq' ? 'pozicione aktive. Apliko online tani' : 'active job openings. Apply online today'}.`} />
        <meta name="keywords" content={`jobs in ${city}, ${city} jobs albania, job vacancies ${city}, pune ne ${city}, work in ${city}, job openings ${city}, hiring in ${city} albania, ${city} albania jobs for foreigners`} />
        <meta property="og:title" content={`${cityInfo.title[language]} | Jobs.al`} />
        <meta property="og:description" content={`Find job openings & vacancies in ${city}, Albania. Browse open positions and apply online.`} />
        <meta property="og:url" content={`https://jobs.al/jobs/location/${slug}`} />
      </Helmet>

      <Navigation />
      
      <div className="min-h-screen bg-background">
        {/* Hero Section */}
        <section className="bg-gradient-hero py-16">
          <div className="container mx-auto px-4">
            <div className="flex items-center gap-3 mb-4">
              <MapPin className="h-10 w-10 text-white" />
              <div>
                <h1 className="text-4xl md:text-5xl font-bold text-white">
                  {cityInfo.title[language]}, {language === 'sq' ? 'Shqipëri' : 'Albania'}
                </h1>
                <p className="text-xl text-white/90 mt-2">
                  {jobs?.length || 0} {language === 'sq' ? 'pozicione të hapura' : 'open positions available'}
                </p>
              </div>
            </div>
            <p className="text-white/80 max-w-3xl mt-4">
              {cityInfo.description[language]}
            </p>
          </div>
        </section>

        {/* Quick Stats */}
        <section className="border-b bg-card">
          <div className="container mx-auto px-4 py-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="font-semibold">{cityInfo.population}</div>
                  <div className="text-sm text-muted-foreground">{language === 'sq' ? 'Popullsi' : 'Population'}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Banknote className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="font-semibold">{cityInfo.avgSalary}</div>
                  <div className="text-sm text-muted-foreground">{language === 'sq' ? 'Rrogë Mes.' : 'Avg. Salary'}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Home className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="font-semibold">{cityInfo.costOfLiving}</div>
                  <div className="text-sm text-muted-foreground">{language === 'sq' ? 'Kosto Jetese' : 'Cost of Living'}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Car className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="font-semibold">{cityInfo.commute}</div>
                  <div className="text-sm text-muted-foreground">{language === 'sq' ? 'Udhëtim Mes.' : 'Avg. Commute'}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Search */}
        <section className="container mx-auto px-4 py-8">
          <div className="relative max-w-xl">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
            <Input
              placeholder={language === 'sq' ? `Kërko punë në ${capitalizedCity}...` : `Search jobs in ${capitalizedCity}...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </section>

        <div className="container mx-auto px-4 pb-12">
          <div className="grid lg:grid-cols-3 gap-8">
            {/* Job Listings */}
            <div className="lg:col-span-2">
              <h2 className="text-2xl font-bold mb-6">
                {language === 'sq' ? `Punë të Fundit në ${capitalizedCity}` : `Latest Jobs in ${capitalizedCity}`}
              </h2>
              
              {isLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3, 4, 5].map(i => (
                    <Card key={i} className="animate-pulse">
                      <CardHeader className="h-24 bg-muted" />
                    </Card>
                  ))}
                </div>
              ) : filteredJobs && filteredJobs.length > 0 ? (
                <div className="space-y-4">
                  {filteredJobs.map((job: any) => (
                    <Link key={job.id} to={`/jobs/${job.slug}`} className="block">
                      <Card className="hover:shadow-lg transition-shadow">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div className="flex gap-4">
                            <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0">
                              {job.companies?.logo_url ? (
                                <img src={job.companies.logo_url} alt={job.companies.name} className="w-8 h-8 object-contain" />
                              ) : (
                                <Building2 className="h-6 w-6 text-primary" />
                              )}
                            </div>
                            <div>
                              <CardTitle className="text-lg">{job.title}</CardTitle>
                              <CardDescription className="flex flex-wrap gap-3 mt-1">
                                <span className="flex items-center gap-1">
                                  <Building2 className="h-3 w-3" />
                                  {job.companies?.name}
                                </span>
                                <span className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {job.location}
                                </span>
                              </CardDescription>
                            </div>
                          </div>
                          <Badge>{job.job_type.replace("_", " ")}</Badge>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center justify-between text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-4 w-4" />
                            {language === 'sq' ? 'Postuar' : 'Posted'} {new Date(job.created_at).toLocaleDateString()}
                          </span>
                          {job.is_salary_visible && (
                            <span className="flex items-center gap-1">
                              <Banknote className="h-4 w-4" />
                              {formatSalary(job.salary_min, job.salary_max, "€")}
                            </span>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                    </Link>
                  ))}
                </div>
              ) : (
                <Card className="p-8 text-center">
                  <p className="text-muted-foreground">
                    {language === 'sq' ? `Nuk u gjetën punë në ${capitalizedCity} në këtë moment.` : `No jobs found in ${capitalizedCity} at the moment.`}
                  </p>
                  <Link to="/jobs">
                    <Button variant="outline" className="mt-4">
                      {language === 'sq' ? 'Shfleto Të Gjitha Punët' : 'Browse All Jobs'}
                    </Button>
                  </Link>
                </Card>
              )}
            </div>

            {/* Sidebar */}
            <div className="space-y-6">
              {/* Top Industries */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {language === 'sq' ? `Industritë Top në ${capitalizedCity}` : `Top Industries in ${capitalizedCity}`}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {cityInfo.topIndustries.map(industry => (
                      <Link key={industry} to={`/jobs/category/${categorySlug(industry)}`}>
                        <Badge variant="secondary" className="cursor-pointer hover:bg-primary hover:text-primary-foreground">
                          {industry}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Top Companies */}
              {topCompanies && topCompanies.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">{language === 'sq' ? 'Punëdhënësit Top' : 'Top Employers'}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {topCompanies.map(company => (
                      <Link 
                        key={company.id}
                        to={`/companies/${company.slug}`}
                        className="flex items-center gap-3 hover:text-primary transition-colors"
                      >
                        <div className="w-8 h-8 bg-muted rounded flex items-center justify-center">
                          {company.logo_url ? (
                            <img src={company.logo_url} alt={company.name} className="w-6 h-6 object-contain" />
                          ) : (
                            <Building2 className="h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-sm">{company.name}</p>
                          <p className="text-xs text-muted-foreground">{company.industry}</p>
                        </div>
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* CTA */}
              <Card className="bg-primary text-primary-foreground">
                <CardContent className="pt-6">
                  <h3 className="font-semibold mb-2">
                    {language === 'sq' ? `Po punësoni në ${capitalizedCity}?` : `Hiring in ${capitalizedCity}?`}
                  </h3>
                  <p className="text-sm opacity-90 mb-4">
                    {language === 'sq' 
                      ? `Postoni punën tuaj dhe arrini mijëra kandidatë të kualifikuar në ${capitalizedCity}.`
                      : `Post your job and reach thousands of qualified candidates in ${capitalizedCity}.`
                    }
                  </p>
                  <Link to="/pricing">
                    <Button variant="secondary" className="w-full">
                      {language === 'sq' ? 'Posto Punë' : 'Post a Job'}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>

        {/* SEO Content Section */}
        <section className="bg-muted/30 py-12">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto prose prose-lg">
              <h2 className="text-2xl font-bold mb-4">
                {language === 'sq' ? `Puna në ${capitalizedCity}, Shqipëri` : `Working in ${capitalizedCity}, Albania`}
              </h2>
              <p className="text-muted-foreground">
                {language === 'sq'
                  ? `${capitalizedCity} është një nga qendrat kryesore të punësimit në Shqipëri, me një popullsi prej ${cityInfo.population} dhe një treg pune të larmishëm. Jobs.al ju lidh me punëdhënësit më të mirë në ${capitalizedCity}.`
                  : `${capitalizedCity} is one of Albania's key employment hubs, with a population of ${cityInfo.population} and a diverse job market. Jobs.al connects you with the best employers in ${capitalizedCity}.`
                }
              </p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
