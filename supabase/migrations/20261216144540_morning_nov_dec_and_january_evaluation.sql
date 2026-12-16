CREATE OR REPLACE FUNCTION public.normalize_morning_dec_jan_evaluation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $function$
DECLARE
  v_period text;
BEGIN
  IF NEW.id = '6672b982-b5b0-45fe-83a8-55ef14e43749' THEN RETURN NULL; END IF;
  IF lower(btrim(coalesce(NEW.shift,''))) <> 'matutino' THEN RETURN NEW; END IF;
  NEW.data := coalesce(NEW.data,'{}'::jsonb);
  v_period := nullif(btrim(NEW.data->>'evaluationPeriod'),'');
  IF TG_OP='UPDATE' AND v_period IS NULL AND OLD.data->>'evaluationPeriod' IS NOT NULL
     AND NEW.activity_date BETWEEN date '2026-11-01' AND date '2027-01-31' THEN
    NEW.data := NEW.data || jsonb_strip_nulls(jsonb_build_object(
      'evaluationPeriod',OLD.data->>'evaluationPeriod',
      'evaluationMonth',OLD.data->>'evaluationMonth',
      'evaluationLabel',OLD.data->>'evaluationLabel'));
    v_period := nullif(btrim(NEW.data->>'evaluationPeriod'),'');
  END IF;
  -- November and December form one term; January starts with the 14 Dec cover.
  -- Old clients still send 2026-12 for January activities: resolve by original date.
  IF v_period = '2026-12' OR
     (v_period IS NULL AND NEW.activity_date BETWEEN date '2026-11-01' AND date '2027-01-31') THEN
    v_period := CASE WHEN NEW.activity_date >= date '2026-12-14' THEN '2027-01' ELSE '2026-11' END;
  END IF;
  IF v_period = '2026-11' THEN
    NEW.data := NEW.data || jsonb_build_object('evaluationPeriod','2026-11','evaluationMonth','Noviembre-diciembre','evaluationLabel','Evaluación de noviembre-diciembre');
  ELSIF v_period = '2027-01' THEN
    NEW.data := NEW.data || jsonb_build_object('evaluationPeriod','2027-01','evaluationMonth','Enero','evaluationLabel','Evaluación de enero');
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.normalize_morning_dec_jan_evaluation() FROM public, anon, authenticated;
UPDATE public.activities SET data=coalesce(data,'{}'::jsonb)
WHERE lower(btrim(shift))='matutino' AND activity_date BETWEEN date '2026-11-01' AND date '2027-01-31'
  AND coalesce(data->>'evaluationPeriod','') IN ('','2026-11','2026-12','2027-01');