CREATE OR REPLACE FUNCTION public.merit_extraordinary_note_valid(p_reason text, p_require_marker boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path TO '' AS $validate$
  WITH raw AS (
    SELECT btrim(coalesce(p_reason,'')) AS reason
  ), parts AS (
    SELECT CASE WHEN strpos(reason,'Justificación:')>0 THEN substring(reason from strpos(reason,'Justificación:')+char_length('Justificación:'))
                WHEN NOT p_require_marker THEN reason ELSE '' END AS note,
           CASE WHEN strpos(reason,'Justificación:')>0 THEN split_part(reason,'Justificación:',1) ELSE '' END AS action
    FROM raw
  ), normalized AS (
    SELECT btrim(regexp_replace(translate(lower(note),'áéíóúüñ','aeiouun'),'[^a-z0-9]+',' ','g')) AS n,
           btrim(regexp_replace(translate(lower(action),'áéíóúüñ','aeiouun'),'[^a-z0-9]+',' ','g')) AS a
    FROM parts
  )
  SELECT char_length(n)>=15 AND cardinality(string_to_array(n,' '))>=3
     AND (SELECT count(DISTINCT w) FROM unnest(string_to_array(n,' ')) AS w)>=3
     AND n <> a
     AND n NOT IN ('limpieza voluntaria de espacios comunes','accion ejemplar de solidaridad e inclusion','representacion destacada de la institucion')
  FROM normalized;
$validate$;
REVOKE ALL ON FUNCTION public.merit_extraordinary_note_valid(text,boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.merit_register_movement(p_token text, p_group_code text, p_points integer DEFAULT NULL::integer, p_reason text DEFAULT NULL::text, p_criteria text[] DEFAULT ARRAY[]::text[], p_client_event_id uuid DEFAULT NULL::uuid, p_captured_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_d public.merit_devices%rowtype;
  v_s public.merit_staff%rowtype;
  v_g public.merit_groups%rowtype;
  v_p public.merit_periods%rowtype;
  v_existing public.merit_movements%rowtype;
  v_id uuid;
  v_c text;
  v_now timestamptz := now();
  v_capture_ts timestamptz := coalesce(p_captured_at,now());
  v_capture_date date;
  v_is_trial boolean := false;
  v_special_points boolean := false;
begin
  select * into v_d
  from public.merit_devices
  where installation_token_hash=public.merit_hash_secret(p_token)
    and active=true;
  if v_d.id is null then return jsonb_build_object('ok',false,'reason','unauthorized'); end if;

  select * into v_s
  from public.merit_staff
  where id=v_d.staff_id and active=true and archived_at is null;
  if v_s.id is null then return jsonb_build_object('ok',false,'reason','staff_inactive'); end if;

  select exists(
    select 1 from public.merit_special_points_access a
    where a.staff_id=v_s.id and a.enabled=true
  ) into v_special_points;

  if v_capture_ts > v_now + interval '5 minutes'
     or v_capture_ts < v_now - interval '72 hours' then
    return jsonb_build_object('ok',false,'reason','invalid_capture_time');
  end if;

  v_capture_date := (v_capture_ts at time zone 'America/Mexico_City')::date;

  select p.* into v_p
  from public.merit_runtime_control c
  join public.merit_periods p on p.id=c.active_period_id
  where c.id=1 and p.status='open'
  limit 1;
  if v_p.id is null then return jsonb_build_object('ok',false,'reason','no_open_period'); end if;

  v_is_trial := lower(trim(v_p.label)) like 'prueba%';

  if v_is_trial then
    if v_s.confirmed_at is null
       and v_s.trial_expires_at is not null
       and v_capture_date > v_s.trial_expires_at::date then
      return jsonb_build_object('ok',false,'reason','trial_expired');
    end if;
  else
    if v_s.must_change_pin then
      return jsonb_build_object('ok',false,'reason','pin_change_required');
    end if;
    if v_s.is_placeholder or v_s.confirmed_at is null then
      return jsonb_build_object('ok',false,'reason','not_confirmed');
    end if;
    if not exists(
      select 1 from public.merit_staff_period_participation pp
      where pp.period_id=v_p.id and pp.staff_id=v_s.id and pp.participating=true
    ) then
      return jsonb_build_object(
        'ok',false,'reason','period_not_authorized',
        'period_id',v_p.id,'period_label',v_p.label
      );
    end if;
  end if;

  if p_client_event_id is not null then
    select * into v_existing
    from public.merit_movements
    where client_event_id=p_client_event_id
    limit 1;
    if v_existing.id is not null then
      if v_existing.staff_id=v_s.id then
        return jsonb_build_object('ok',true,'duplicate',true,'movement_id',v_existing.id,'server_time',now());
      end if;
      return jsonb_build_object('ok',false,'reason','duplicate_event_conflict');
    end if;
  end if;

  select * into v_g
  from public.merit_groups
  where group_code=p_group_code and active=true;
  if v_g.id is null then return jsonb_build_object('ok',false,'reason','invalid_group'); end if;

  if p_points is not null then
    if v_special_points then
      if p_points=0 or p_points < -50 or p_points > 50 then
        return jsonb_build_object('ok',false,'reason','invalid_special_points','min_points',-50,'max_points',50);
      end if;
    elsif (
      p_points=0
      or p_points not in (-15,-10,-5,-4,-3,-2,-1,1,2,3,4,5,10,15)
      or (
        p_points in (-15,-10,10,15)
        and v_s.id <> '66f7e427-8034-4177-987a-f96575820d4b'::uuid
        and (v_capture_ts at time zone 'America/Mexico_City')::date < date '2026-12-01'
      )
    ) then
      return jsonb_build_object('ok',false,'reason','invalid_points');
    end if;
  end if;

  if p_points is not null and nullif(btrim(p_reason),'') is null then
    return jsonb_build_object('ok',false,'reason','reason_required');
  end if;

  if p_points = 15 and not public.merit_extraordinary_note_valid(p_reason,true) then
    return jsonb_build_object('ok',false,'reason','extraordinary_note_required');
  end if;

  if p_points = -15 and btrim(coalesce(p_reason,'')) <> 'Alumnos en pisos que no les corresponden.' and position('Observación:' in coalesce(p_reason,'')) = 0 and not v_special_points then
    return jsonb_build_object('ok',false,'reason','severe_note_required');
  end if;

  if p_points is null and coalesce(array_length(p_criteria,1),0)=0 then
    return jsonb_build_object('ok',false,'reason','empty_movement');
  end if;

  foreach v_c in array coalesce(p_criteria,array[]::text[]) loop
    if v_c not in ('cleanliness','uniform','punctuality','coexistence','responsibility','attitude','institutional_participation') then
      return jsonb_build_object('ok',false,'reason','invalid_criterion','criterion',v_c);
    end if;
  end loop;

  insert into public.merit_movements(
    period_id,group_id,staff_id,device_id,points,reason,client_event_id,captured_at
  )
  values(
    v_p.id,v_g.id,v_s.id,v_d.id,p_points,nullif(btrim(p_reason),''),
    p_client_event_id,v_capture_ts
  )
  returning id into v_id;

  insert into public.merit_movement_criteria(movement_id,criterion_code)
  select v_id,x from unnest(coalesce(p_criteria,array[]::text[])) x
  on conflict do nothing;

  update public.merit_devices set last_seen_at=now() where id=v_d.id;

  return jsonb_build_object(
    'ok',true,'movement_id',v_id,'server_time',now(),'captured_at',v_capture_ts,
    'group',v_g.group_code,'points',p_points,
    'criteria',to_jsonb(coalesce(p_criteria,array[]::text[])),
    'period_id',v_p.id,'period_label',v_p.label,'trial',v_is_trial,
    'special_points',v_special_points
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.merit_register_special_movement(p_token text, p_group_code text, p_points integer, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_d public.merit_devices%rowtype;
  v_s public.merit_staff%rowtype;
  v_g public.merit_groups%rowtype;
  v_p public.merit_periods%rowtype;
  v_id uuid;
  v_today date := (now() at time zone 'America/Mexico_City')::date;
  v_training boolean := v_today < date '2026-12-01';
begin
  select * into v_d
  from public.merit_devices
  where installation_token_hash=public.merit_hash_secret(p_token)
    and active=true
  limit 1;
  if v_d.id is null then return jsonb_build_object('ok',false,'reason','unauthorized'); end if;

  select * into v_s
  from public.merit_staff
  where id=v_d.staff_id and active=true and archived_at is null;
  if v_s.id is null then return jsonb_build_object('ok',false,'reason','staff_inactive'); end if;

  if not exists(
    select 1 from public.merit_special_points_access a
    where a.staff_id=v_s.id and a.enabled=true
  ) then
    return jsonb_build_object('ok',false,'reason','special_points_not_allowed');
  end if;

  if p_points is null or p_points=0 or p_points < -50 or p_points > 50 then
    return jsonb_build_object('ok',false,'reason','invalid_special_points','min_points',-50,'max_points',50);
  end if;
  if nullif(btrim(p_reason),'') is null then
    return jsonb_build_object('ok',false,'reason','reason_required');
  end if;

  if p_points=15 and not public.merit_extraordinary_note_valid(p_reason,false) then
    return jsonb_build_object('ok',false,'reason','extraordinary_note_required');
  end if;

  select * into v_g
  from public.merit_groups
  where group_code=p_group_code and active=true;
  if v_g.id is null then return jsonb_build_object('ok',false,'reason','invalid_group'); end if;

  if v_training then
    insert into public.merit_special_points_test_log(staff_id,group_id,points,reason)
    values(v_s.id,v_g.id,p_points,btrim(p_reason))
    returning id into v_id;
    update public.merit_devices set last_seen_at=now() where id=v_d.id;
    return jsonb_build_object(
      'ok',true,'training',true,'test_id',v_id,'group',v_g.group_code,'points',p_points,
      'message','Prueba registrada. No afecta el ranking.'
    );
  end if;

  select * into v_p
  from public.merit_periods
  where status='open'
    and v_today between starts_at and ends_at
  order by starts_at desc
  limit 1;
  if v_p.id is null then return jsonb_build_object('ok',false,'reason','no_open_period'); end if;

  if not exists(
    select 1 from public.merit_staff_period_participation pp
    where pp.period_id=v_p.id and pp.staff_id=v_s.id and pp.participating=true
  ) then
    return jsonb_build_object('ok',false,'reason','period_not_authorized','period_id',v_p.id,'period_label',v_p.label);
  end if;

  insert into public.merit_movements(period_id,group_id,staff_id,device_id,points,reason,captured_at)
  values(v_p.id,v_g.id,v_s.id,v_d.id,p_points,btrim(p_reason),now())
  returning id into v_id;

  update public.merit_devices set last_seen_at=now() where id=v_d.id;

  return jsonb_build_object(
    'ok',true,'training',false,'movement_id',v_id,'group',v_g.group_code,'points',p_points,
    'period_id',v_p.id,'period_label',v_p.label
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.merit_public_group_movements(p_group_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_p public.merit_periods%rowtype;
  v_group_id uuid;
  v_bonus int := 0;
  v_earned int := 0;
  v_lost int := 0;
  v_adjustment int := 0;
  v_total int := 0;
  v_details jsonb := '[]'::jsonb;
begin
  select * into v_p
  from public.merit_periods
  where status in ('open','frozen','closed','published')
    and (now() at time zone 'America/Mexico_City')::date between starts_at and ends_at
  order by starts_at desc
  limit 1;

  if v_p.id is null then
    return jsonb_build_object('ok',false,'reason','no_period');
  end if;

  select id into v_group_id
  from public.merit_groups
  where group_code=p_group_code and active=true
  limit 1;

  if v_group_id is null then
    return jsonb_build_object('ok',false,'reason','group_not_found');
  end if;

  select
    coalesce(sum(case when m.status='valid' and m.points>0 and m.reason='Bono de arranque consolidado · Cierre noviembre 2026' then m.points else 0 end),0)::int,
    coalesce(sum(case when m.status='valid' and m.points>0 and coalesce(m.reason,'')<>'Bono de arranque consolidado · Cierre noviembre 2026' then m.points else 0 end),0)::int,
    abs(coalesce(sum(case when m.status='valid' and m.points<0 then m.points else 0 end),0))::int
  into v_bonus,v_earned,v_lost
  from public.merit_movements m
  where m.period_id=v_p.id and m.group_id=v_group_id;

  select coalesce(a.deduction,0)+coalesce(a.quality_adjustment,0)
  into v_adjustment
  from public.merit_monthly_bitacora_adjustments a
  where a.period_id=v_p.id and a.group_id=v_group_id;

  v_adjustment:=coalesce(v_adjustment,0);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'reason',public_reason,
      'count',cnt,
      'points',points_total,
      'kind',kind
    )
    order by
      case kind when 'bonus' then 0 when 'positive' then 1 else 2 end,
      abs(points_total) desc,
      public_reason
  ),'[]'::jsonb)
  into v_details
  from (
    select
      case
        when reason='Bono de arranque consolidado · Cierre noviembre 2026' then 'Bono de arranque'
        when (case when points=15 then split_part(reason,' Justificación:',1) else reason end) = any(array[
          'Salón limpio.','Mobiliario limpio.','Dejan limpio el salón al finalizar la clase.','Cumplen con la limpieza asignada.','Iniciativa propia para limpiar.','Limpieza voluntaria de espacios comunes.',
          'Uniforme completo.','Uniforme correspondiente al día.','Uniforme completo y sudadera institucional visible.','Uso adecuado del uniforme.','Cumplimiento del uniforme en eventos.','Cumplimiento grupal durante toda la semana.',
          'Inicio puntual de clase.','Puntualidad en cambios de clase.','Regreso puntual al salón.','Puntualidad en eventos escolares.','Cumplimiento puntual de horarios durante la jornada.','Puntualidad grupal durante toda la semana.',
          'Trato respetuoso entre compañeros.','Respeto hacia el personal escolar.','Integración de todos los compañeros.','Colaboración y apoyo entre compañeros.','Resolución pacífica de conflictos.','Acción ejemplar de solidaridad e inclusión.',
          'Materiales de trabajo completos.','Cumplimiento de actividades asignadas.','Buen trabajo durante la clase.','Cuidado del mobiliario escolar.','Cumplimiento de actividades durante suplencias.','Cumplimiento destacado de responsabilidades grupales.','Nadie usa celular durante la clase.',
          'Buen comportamiento en clase.','Atienden las indicaciones.','Mantienen el orden durante la clase.','Actitud respetuosa ante correcciones.','Buena disposición para trabajar.','Comportamiento ejemplar sin supervisión constante.',
          'Participación en ceremonias cívicas.','Participación en actividades institucionales.','Participación en actividades deportivas o culturales.','Apoyo en la organización de eventos.','Participación destacada en concursos.','Representación destacada de la institución.',
          'Formación puntual al inicio de clases.','Formación inicial por iniciativa propia.','Formación ordenada al inicio de clases.','Formación puntual después del receso.','Formación después del receso por iniciativa propia.','Formación ordenada después del receso.',
          'Salón sucio.','Mobiliario sucio.','Dejan basura al finalizar la clase.','Incumplen con la limpieza asignada.','No limpian pese a las indicaciones.','Ensucian intencionalmente espacios escolares.',
          'Uniforme incompleto.','Uniforme incorrecto.','Sudadera ajena visible o institucional debajo.','Uso inadecuado del uniforme.','Incumplimiento del uniforme en eventos.','Incumplimiento grupal reiterado del uniforme.',
          'Retraso grupal a clase.','Retraso en cambios de clase.','Regreso tardío al salón.','Retraso grupal en eventos.','Retrasos reiterados durante la jornada.','Retrasos grupales reiterados durante la semana.',
          'Burlas o expresiones ofensivas colectivas.','Faltas de respeto hacia el personal escolar.','Exclusión intencional de compañeros.','Juegos bruscos de carácter colectivo.','Conflictos colectivos que afectan la convivencia.','Agresiones colectivas comprobadas.',
          'Falta generalizada de materiales.','Incumplimiento generalizado de actividades.','Falta generalizada de trabajo.','Daño intencional colectivo al mobiliario.','Incumplimiento durante suplencias.','Incumplimiento de compromisos grupales.','Algún integrante usa celular sin autorización.','Alumnos en pisos que no les corresponden.',
          'Interrupciones constantes en clase.','Ignoran reiteradamente las indicaciones.','Conductas que distraen al grupo.','Actitud desafiante ante correcciones.','Negativa grupal a trabajar.',
          'Indisciplina durante ceremonias cívicas.','Incumplimiento injustificado de actividades institucionales.','Abandono colectivo de actividades sin autorización.','Incumplimiento de compromisos en eventos.','Interrupción intencional de eventos.','Conducta colectiva que impide el desarrollo de un evento.',
          'Retraso en la formación inicial.','No se forman al inicio pese a las indicaciones.','Desorden durante la formación inicial.','Retraso en la formación después del receso.','No se forman después del receso pese a las indicaciones.','Desorden durante la formación después del receso.'
        ]) then (case when points=15 then split_part(reason,' Justificación:',1) else reason end)
        when points>0 then 'Otro reconocimiento registrado'
        else 'Otro incumplimiento registrado'
      end as public_reason,
      case when reason='Bono de arranque consolidado · Cierre noviembre 2026' then 'bonus'
           when points>0 then 'positive' else 'negative' end as kind,
      count(*)::int as cnt,
      sum(points)::int as points_total
    from public.merit_movements
    where period_id=v_p.id and group_id=v_group_id and status='valid' and points is not null and points<>0
    group by 1,2
  ) s;

  v_total := v_bonus + v_earned - v_lost + v_adjustment;

  return jsonb_build_object(
    'ok',true,
    'group_code',p_group_code,
    'period',jsonb_build_object('id',v_p.id,'label',v_p.label),
    'bonus',v_bonus,
    'earned',v_earned,
    'lost',v_lost,
    'adjustment',v_adjustment,
    'total',v_total,
    'details',v_details
  );
end
$function$;

NOTIFY pgrst, 'reload schema';
