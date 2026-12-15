// Preserve the original request and award additional places within the programme limit.
export function refreshTokenCounts(db) {
  db.exec(`WITH households AS MATERIALIZED (
    SELECT homeId,count(*) AS eligible FROM members WHERE member_age(dob,age)>=5 GROUP BY homeId
  ), updated AS MATERIALIZED (
    SELECT t.id,coalesce(h.eligible,0) AS eligible,
      t.initialCount + min(max(0,coalesce(h.eligible,0)-t.initialEligible) *
        CASE WHEN e.per='member' THEN e."limit" ELSE 1 END,
        CASE WHEN e.per='home' THEN max(0,e."limit"-t.initialCount) ELSE 2147483647 END) AS quantity
    FROM food_tokens t JOIN events_posts e ON e.id=t.eventId LEFT JOIN households h ON h.homeId=t.homeId
    WHERE t.redeemed=0 AND e.endAt>strftime('%Y-%m-%dT%H:%M','now','+330 minutes')
  ) UPDATE food_tokens SET eligibleMembers=u.eligible,count=coalesce(u.quantity,food_tokens.count)
    FROM updated u WHERE food_tokens.id=u.id AND
    (eligibleMembers IS NOT u.eligible OR (u.quantity IS NOT NULL AND food_tokens.count<>u.quantity))`)
}
