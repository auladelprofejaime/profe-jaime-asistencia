CREATE OR REPLACE FUNCTION public.normalize_morning_dec_jan_evaluation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $function$
DECLARE
  v_period text;
BEGIN
  -- The deleted 7 December activity must not be recreated by an old device cache.
  IF NEW.id = '6672b982-b5b0-45fe-83a8-55ef14e43749' THEN
    RETURN NULL;
  END IF;
  IF lower(btrim(coalesce(NEW.shift,''))) <> 'matutino' THEN RETURN NEW; END IF;
  NEW.data := coalesce(NEW.data,'{}'::jsonb);
  v_period := nullif(btrim(NEW.data->>'evaluationPeriod'),'');
  -- Preserve an explicit evaluation month if an old snapshot omits it.
  IF TG_OP='UPDATE' AND v_period IS NULL AND OLD.data->>'evaluationPeriod' IS NOT NULL
      AND NEW.activity_date BETWEEN date '2026-12-01' AND date '2027-01-31' THEN
    NEW.data := NEW.data || jsonb_strip_nulls(jsonb_build_object(
      'evaluationPeriod',OLD.data->>'evaluationPeriod',
      'evaluationMonth',OLD.data->>'evaluationMonth',
      'evaluationLabel',OLD.data->>'evaluationLabel'));
    v_period := nullif(btrim(NEW.data->>'evaluationPeriod'),'');
  END IF;
  IF v_period IN ('2026-12','2027-01') OR
     (v_period IS NULL AND NEW.activity_date BETWEEN date '2026-12-01' AND date '2027-01-31') THEN
    NEW.data := NEW.data || jsonb_build_object('evaluationPeriod','2026-12','evaluationMonth','Diciembre-enero','evaluationLabel','Evaluación de diciembre-enero');
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.normalize_morning_dec_jan_evaluation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER normalize_morning_dec_jan_evaluation
BEFORE INSERT OR UPDATE ON public.activities
FOR EACH ROW EXECUTE FUNCTION public.normalize_morning_dec_jan_evaluation();
DELETE FROM public.activities WHERE id='6672b982-b5b0-45fe-83a8-55ef14e43749'
 AND shift='Matutino' AND title='Avance de proyecto integrador del trimestre' AND activity_date=date '2026-12-07';
UPDATE public.activities SET data=coalesce(data,'{}'::jsonb)
WHERE shift='Matutino' AND (
 data->>'evaluationPeriod' IN ('2026-12','2027-01')
 OR (nullif(btrim(data->>'evaluationPeriod'),'') IS NULL AND activity_date BETWEEN date '2026-12-01' AND date '2027-01-31')
);
