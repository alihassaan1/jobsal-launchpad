-- Job salaries are shown in euros only.
-- Amounts under 10,000 marked ALL were typed in euros by employers (the old form was labelled ALL), so only the label changes.
-- Larger amounts were real lek figures and are converted at about 93.5 lek per euro, rounded to the nearest 10 euros.
UPDATE public.jobs SET salary_currency = 'EUR'
WHERE salary_currency = 'ALL' AND greatest(coalesce(salary_min, 0), coalesce(salary_max, 0)) < 10000;

UPDATE public.jobs SET
  salary_min = CASE WHEN salary_min IS NULL THEN NULL ELSE (round(salary_min / 93.5 / 10.0) * 10)::int END,
  salary_max = CASE WHEN salary_max IS NULL THEN NULL ELSE (round(salary_max / 93.5 / 10.0) * 10)::int END,
  salary_currency = 'EUR'
WHERE salary_currency = 'ALL';

UPDATE public.jobs SET salary_currency = 'EUR' WHERE salary_currency IS NULL;
ALTER TABLE public.jobs ALTER COLUMN salary_currency SET DEFAULT 'EUR';
