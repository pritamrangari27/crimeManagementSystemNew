const express = require('express');
const router = express.Router();
const { verifyToken, requireRole } = require('../utils/jwtAuth');
const { createNotification, notifyUsers } = require('./notifications');

// ══════════════════════════════════════════════════════════════
//  1. DIGITAL CASE WORKFLOW ENGINE
// ══════════════════════════════════════════════════════════════

const WORKFLOW_STAGES = [
  'FIR Filed',
  'Under Review',
  'Investigation',
  'Charge Sheet Filed',
  'Court Proceedings',
  'Closed'
];

// Get workflow stages list
router.get('/workflow/stages', (req, res) => {
  res.json({ status: 'success', data: WORKFLOW_STAGES });
});

// Get FIR workflow timeline
router.get('/workflow/fir/:id', verifyToken, (req, res) => {
  req.db.get(`SELECT id, fir_number, crime_type, status, workflow_stage, created_at, updated_at FROM firs WHERE id = ?`,
    [req.params.id], (err, fir) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      if (!fir) return res.status(404).json({ status: 'error', message: 'FIR not found' });

      const currentIdx = WORKFLOW_STAGES.indexOf(fir.workflow_stage || 'FIR Filed');
      const timeline = WORKFLOW_STAGES.map((stage, i) => ({
        stage,
        status: i < currentIdx ? 'completed' : i === currentIdx ? 'current' : 'pending',
        order: i + 1
      }));

      res.json({ status: 'success', data: { fir, timeline, currentStage: currentIdx } });
    });
});

// Helper: send bell notification + automated in-app system mail when a case changes stage
const sendStageUpdateMailAndNotification = (db, senderUser, fir, previousStage, newStage) => {
  if (!fir || !fir.user_id) return;
  const firRef = fir.fir_number || `#${fir.id}`;
  const stageNum = Math.max(1, WORKFLOW_STAGES.indexOf(newStage) + 1);
  const subject = `Case Update: ${firRef} moved to ${newStage}`;
  const body = [
    `Hello,`,
    ``,
    `Your FIR case has progressed to a new stage in the investigation workflow:`,
    ``,
    `• FIR Number: ${firRef}`,
    `• Crime Type: ${fir.crime_type || 'N/A'}`,
    previousStage && previousStage !== newStage ? `• Previous Stage: ${previousStage}` : null,
    `• Current Stage: ${newStage} (Step ${stageNum} of ${WORKFLOW_STAGES.length})`,
    `• Updated By: ${senderUser?.username || 'Department'} (${senderUser?.role || 'Police'})`,
    `• Updated At: ${new Date().toLocaleString('en-IN')}`,
    ``,
    `You can reply directly to this mail if you have additional information or questions.`,
  ].filter((line) => line !== null).join('\n');

  // 1. Bell notification
  createNotification(
    db,
    fir.user_id,
    `Case Stage Updated: ${newStage}`,
    `Your FIR ${firRef} (${fir.crime_type || 'Case'}) has moved to: ${newStage}`,
    'workflow',
    'FIR',
    fir.id
  );

  // 2. Automated in-app System Mail
  ensureMailTable(db, (mailErr) => {
    if (mailErr) return;
    db.get(`SELECT id, username, role FROM users WHERE id = ?`, [fir.user_id], (uErr, recipient) => {
      if (uErr || !recipient) return;
      db.run(
        `INSERT INTO system_messages (sender_id, sender_username, sender_role, recipient_id, recipient_username, recipient_role, subject, body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          senderUser?.id || 0,
          senderUser?.username || 'System',
          senderUser?.role || 'Police',
          recipient.id,
          recipient.username,
          recipient.role,
          subject,
          body,
        ]
      );
    });
  });
};

// Advance workflow stage
router.put('/workflow/fir/:id/advance', verifyToken, requireRole('Police', 'Admin'), (req, res) => {
  const firId = req.params.id;

  req.db.get(`SELECT id, fir_number, workflow_stage, user_id, crime_type FROM firs WHERE id = ?`, [firId], (err, fir) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    if (!fir) return res.status(404).json({ status: 'error', message: 'FIR not found' });

    const prevStage = fir.workflow_stage || 'FIR Filed';
    const currentIdx = WORKFLOW_STAGES.indexOf(prevStage);
    if (currentIdx >= WORKFLOW_STAGES.length - 1) {
      return res.status(400).json({ status: 'error', message: 'Case is already closed' });
    }

    const nextStage = WORKFLOW_STAGES[currentIdx + 1];
    req.db.run(`UPDATE firs SET workflow_stage = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [nextStage, firId], function(err2) {
        if (err2) return res.status(500).json({ status: 'error', message: 'Database error' });

        // Notify the complainant via bell notification + automated system mail
        sendStageUpdateMailAndNotification(req.db, req.user, fir, prevStage, nextStage);

        res.json({ status: 'success', message: `Moved to ${nextStage}`, data: { stage: nextStage, stageIndex: currentIdx + 1 } });
      });
  });
});

// Set workflow stage directly (Admin & Police)
router.put('/workflow/fir/:id/set', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const { stage } = req.body;
  if (!WORKFLOW_STAGES.includes(stage)) {
    return res.status(400).json({ status: 'error', message: 'Invalid stage' });
  }

  req.db.get(`SELECT id, fir_number, workflow_stage, user_id, crime_type FROM firs WHERE id = ?`, [req.params.id], (fErr, fir) => {
    if (fErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    if (!fir) return res.status(404).json({ status: 'error', message: 'FIR not found' });

    const prevStage = fir.workflow_stage || 'FIR Filed';
    req.db.run(`UPDATE firs SET workflow_stage = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [stage, req.params.id], function(err) {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });

        if (prevStage !== stage) {
          sendStageUpdateMailAndNotification(req.db, req.user, fir, prevStage, stage);
        }

        res.json({ status: 'success', message: `Stage set to ${stage}` });
      });
  });
});

// ══════════════════════════════════════════════════════════════
//  2. AUTO FIR NUMBER GENERATION
// ══════════════════════════════════════════════════════════════

router.get('/generate-fir-number', verifyToken, (req, res) => {
  const { state = 'MH', city = 'MUM' } = req.query;
  const year = new Date().getFullYear();

  req.db.get(`SELECT MAX(id) as max_id FROM firs`, [], (err, row) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    const serial = (row?.max_id || 0) + 1;
    const firNumber = `FIR-${year}-${state.toUpperCase()}-${city.toUpperCase()}-${String(serial).padStart(5, '0')}`;
    res.json({ status: 'success', data: { fir_number: firNumber } });
  });
});

// ══════════════════════════════════════════════════════════════
//  3. POLICE RESOURCE ALLOCATION
// ══════════════════════════════════════════════════════════════

// Get officer workload overview
router.get('/allocation/workload', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const sql = `
    SELECT p.id, p.police_id, p.name, p.station_name, p.station_id,
           COALESCE(p.active_cases, 0) as active_cases,
           COUNT(f.id) as assigned_firs,
           SUM(CASE WHEN f.status = 'Sent' THEN 1 ELSE 0 END) as pending_firs
    FROM police p
    LEFT JOIN firs f ON f.assigned_police_id = p.police_id AND f.status != 'Rejected'
    GROUP BY p.id, p.police_id, p.name, p.station_name, p.station_id, p.active_cases
    ORDER BY assigned_firs ASC`;

  req.db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    res.json({ status: 'success', data: rows || [] });
  });
});

// Auto-assign FIR to least-busy officer at a station
router.post('/allocation/auto-assign/:firId', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const firId = req.params.firId;

  req.db.get(`SELECT id, station_id, crime_type, user_id, fir_number FROM firs WHERE id = ?`, [firId], (err, fir) => {
    if (err || !fir) return res.status(404).json({ status: 'error', message: 'FIR not found' });

    // Find least-busy officer at the same station — prefer crime-type match
    const sql = `
      SELECT p.police_id, p.name, p.crime_type as specialty,
             COUNT(f.id) as case_count
      FROM police p
      LEFT JOIN firs f ON f.assigned_police_id = p.police_id AND f.status NOT IN ('Rejected', 'Closed')
      WHERE p.station_id = ?
      GROUP BY p.police_id, p.name, p.crime_type
      ORDER BY
        CASE WHEN p.crime_type = ? THEN 0 ELSE 1 END,
        COUNT(f.id) ASC
      LIMIT 1`;

    req.db.get(sql, [fir.station_id, fir.crime_type], (err2, officer) => {
      if (err2 || !officer) return res.status(404).json({ status: 'error', message: 'No officers available at this station' });

      req.db.run(`UPDATE firs SET assigned_police_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [officer.police_id, firId], function(err3) {
          if (err3) return res.status(500).json({ status: 'error', message: 'Database error' });

          // Notify the assigned officer's user account
          req.db.get(`SELECT id FROM users WHERE badge_number = ? OR username = ?`,
            [officer.police_id, officer.police_id], (_, userRow) => {
              if (userRow) {
                createNotification(req.db, userRow.id,
                  'New Case Assigned',
                  `FIR ${fir.fir_number || '#' + fir.id} (${fir.crime_type}) has been assigned to you.`,
                  'assignment', 'FIR', fir.id);
              }
            });

          res.json({
            status: 'success',
            message: `Assigned to ${officer.name}`,
            data: { officer_id: officer.police_id, officer_name: officer.name, specialty: officer.specialty, case_count: officer.case_count }
          });
        });
    });
  });
});

// ══════════════════════════════════════════════════════════════
//  4. CRIME PATTERN DETECTION
// ══════════════════════════════════════════════════════════════

router.get('/patterns', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const queries = {
    // Repeat crime locations (≥2 FIRs at same location)
    hotspotLocations: `
      SELECT location, COUNT(*) as crime_count, 
             STRING_AGG(DISTINCT crime_type, ', ') as crime_types,
             MAX(crime_date) as last_incident
      FROM firs WHERE location IS NOT NULL AND location != ''
      GROUP BY location HAVING COUNT(*) >= 2
      ORDER BY crime_count DESC LIMIT 15`,

    // Time-of-day pattern
    timePatterns: `
      SELECT crime_time,
             CASE
               WHEN crime_time < '06:00' THEN 'Night (00-06)'
               WHEN crime_time < '12:00' THEN 'Morning (06-12)'
               WHEN crime_time < '18:00' THEN 'Afternoon (12-18)'
               ELSE 'Evening (18-24)'
             END as time_slot,
             crime_type, COUNT(*) as count
      FROM firs WHERE crime_time IS NOT NULL AND crime_time != ''
      GROUP BY crime_time, crime_type
      ORDER BY count DESC LIMIT 20`,

    // Monthly trend by crime type
    monthlyTrend: `
      SELECT TO_CHAR(TO_DATE(crime_date, 'YYYY-MM-DD'), 'YYYY-MM') as month,
             crime_type, COUNT(*) as count
      FROM firs WHERE crime_date IS NOT NULL AND crime_date != ''
      GROUP BY month, crime_type
      ORDER BY month DESC, count DESC LIMIT 30`,

    // Repeat offenders (accused appearing in multiple FIRs)
    repeatOffenders: `
      SELECT accused, COUNT(*) as fir_count,
             STRING_AGG(DISTINCT crime_type, ', ') as crime_types,
             STRING_AGG(DISTINCT location, ', ') as locations
      FROM firs WHERE accused IS NOT NULL AND accused != ''
      GROUP BY accused HAVING COUNT(*) >= 2
      ORDER BY fir_count DESC LIMIT 10`,

    // Crime type distribution by time slot
    crimeByTimeSlot: `
      SELECT
        CASE
          WHEN crime_time < '06:00' THEN 'Night'
          WHEN crime_time < '12:00' THEN 'Morning'
          WHEN crime_time < '18:00' THEN 'Afternoon'
          ELSE 'Evening'
        END as time_slot,
        COUNT(*) as count
      FROM firs WHERE crime_time IS NOT NULL AND crime_time != ''
      GROUP BY time_slot
      ORDER BY count DESC`
  };

  const results = {};
  const keys = Object.keys(queries);
  let completed = 0;

  keys.forEach(key => {
    req.db.all(queries[key], [], (err, rows) => {
      results[key] = err ? [] : (rows || []);
      completed++;
      if (completed === keys.length) {
        res.json({ status: 'success', data: results });
      }
    });
  });
});

// ══════════════════════════════════════════════════════════════
//  5. FIR SIMILARITY DETECTION
// ══════════════════════════════════════════════════════════════

// Simple text similarity using word overlap (Jaccard-like, no external deps)
function textSimilarity(text1, text2) {
  if (!text1 || !text2) return 0;
  const tokenize = (t) => {
    const stops = new Set(['the','a','an','is','was','were','are','in','on','at','to','of','and','or','for','with','by','from','as','it','my','i','he','she','they','this','that','not','but']);
    return t.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2 && !stops.has(w));
  };
  const words1 = new Set(tokenize(text1));
  const words2 = new Set(tokenize(text2));
  if (words1.size === 0 || words2.size === 0) return 0;
  const intersection = [...words1].filter(w => words2.has(w)).length;
  const union = new Set([...words1, ...words2]).size;
  return union > 0 ? intersection / union : 0;
}

router.post('/similarity/check', verifyToken, (req, res) => {
  const { description, crime_type, threshold = 0.25 } = req.body;
  if (!description || description.trim().length < 10) {
    return res.status(400).json({ status: 'error', message: 'Description must be at least 10 characters' });
  }

  // Get recent FIRs to compare against
  const sql = crime_type
    ? `SELECT id, fir_number, crime_type, crime_description, purpose, accused, location, created_at FROM firs WHERE crime_type = ? ORDER BY created_at DESC LIMIT 100`
    : `SELECT id, fir_number, crime_type, crime_description, purpose, accused, location, created_at FROM firs ORDER BY created_at DESC LIMIT 200`;

  const params = crime_type ? [crime_type] : [];

  req.db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });

    const inputText = description.trim();
    const matches = (rows || []).map(fir => {
      const firText = [fir.crime_description, fir.purpose, fir.accused, fir.location].filter(Boolean).join(' ');
      const score = textSimilarity(inputText, firText);
      return { ...fir, similarity: Math.round(score * 100) };
    })
    .filter(m => m.similarity >= threshold * 100)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 10);

    res.json({ status: 'success', data: { similar_firs: matches, total_compared: rows?.length || 0 } });
  });
});

// ══════════════════════════════════════════════════════════════
//  6. CRIMINAL NETWORK ANALYSIS
// ══════════════════════════════════════════════════════════════

// Get network graph data (nodes = criminals, edges = shared crimes/cases)
router.get('/network/graph', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  // Auto-build links from shared crime attributes
  const nodesSql = `SELECT id, "Criminal_name" as name, crime_type, station_name, city, status FROM criminals`;
  const linksSql = `SELECT * FROM criminal_network ORDER BY strength DESC`;

  // Also find implicit links: criminals sharing the same crime_type + station
  const implicitSql = `
    SELECT c1.id as source, c2.id as target,
           c1.crime_type, c1.station_name,
           'same_crime_station' as link_type
    FROM criminals c1
    JOIN criminals c2 ON c1.crime_type = c2.crime_type
                     AND c1.station_name = c2.station_name
                     AND c1.id < c2.id`;

  let results = {};
  let done = 0;
  const finish = () => {
    done++;
    if (done < 3) return;

    const nodes = (results.nodes || []).map(n => ({
      id: n.id, name: n.name, crime_type: n.crime_type,
      station: n.station_name, city: n.city, status: n.status
    }));

    const explicitEdges = (results.links || []).map(l => ({
      source: l.criminal_id_1, target: l.criminal_id_2,
      type: l.link_type, strength: l.strength, description: l.description
    }));

    const implicitEdges = (results.implicit || []).map(l => ({
      source: l.source, target: l.target,
      type: l.link_type, strength: 1, description: `Shared: ${l.crime_type} @ ${l.station_name}`
    }));

    // Deduplicate edges
    const edgeKey = (e) => `${Math.min(e.source, e.target)}-${Math.max(e.source, e.target)}`;
    const seen = new Set();
    const edges = [...explicitEdges, ...implicitEdges].filter(e => {
      if (!e.source || !e.target) return false;
      const k = edgeKey(e);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    res.json({ status: 'success', data: { nodes, edges } });
  };

  req.db.all(nodesSql, [], (e, r) => { results.nodes = r || []; finish(); });
  req.db.all(linksSql, [], (e, r) => { results.links = r || []; finish(); });
  req.db.all(implicitSql, [], (e, r) => { results.implicit = r || []; finish(); });
});

// Add explicit link between criminals
router.post('/network/link', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const { criminal_id_1, criminal_id_2, link_type, description, fir_id, strength = 1 } = req.body;
  if (!criminal_id_1 || !criminal_id_2 || !link_type) {
    return res.status(400).json({ status: 'error', message: 'criminal_id_1, criminal_id_2, and link_type are required' });
  }
  req.db.run(
    `INSERT INTO criminal_network (criminal_id_1, criminal_id_2, link_type, description, fir_id, strength) VALUES (?, ?, ?, ?, ?, ?)`,
    [criminal_id_1, criminal_id_2, link_type, description || '', fir_id || null, strength],
    function(err) {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      res.json({ status: 'success', message: 'Link created', id: this.lastID });
    }
  );
});

// Delete a network link
router.delete('/network/link/:id', verifyToken, requireRole('Admin'), (req, res) => {
  req.db.run(`DELETE FROM criminal_network WHERE id = ?`, [req.params.id], function(err) {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    res.json({ status: 'success' });
  });
});

// ══════════════════════════════════════════════════════════════
//  7. CRIME STATISTICS EXPORT
// ══════════════════════════════════════════════════════════════

// Export as CSV
router.get('/export/csv', verifyToken, requireRole('Admin'), (req, res) => {
  const { type = 'firs' } = req.query;

  let sql;
  if (type === 'criminals') {
    sql = `SELECT id, "Criminal_name" as name, crime_type, crime_date, station_name, city, state, address, status, created_at FROM criminals ORDER BY id`;
  } else {
    sql = `SELECT id, fir_number, crime_type, crime_description, accused, relation, COALESCE(complainant_name, name) as complainant, COALESCE(complainant_phone, number) as phone, age, station_name, location, address, purpose, evidence, assigned_police_id, status, workflow_stage, priority, crime_date, crime_time, latitude, longitude, created_at, updated_at FROM firs ORDER BY id`;
  }

  req.db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    if (!rows || rows.length === 0) return res.status(404).json({ status: 'error', message: 'No data to export' });

    const headers = Object.keys(rows[0]);
    const csvLines = [headers.join(',')];
    rows.forEach(row => {
      csvLines.push(headers.map(h => {
        let val = row[h] ?? '';
        val = String(val).replace(/"/g, '""');
        return val.includes(',') || val.includes('"') || val.includes('\n') ? `"${val}"` : val;
      }).join(','));
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=${type}_report_${Date.now()}.csv`);
    res.send(csvLines.join('\n'));
  });
});

// Export as JSON (for Excel conversion on frontend)
router.get('/export/json', verifyToken, requireRole('Admin'), (req, res) => {
  const { type = 'firs' } = req.query;

  const queries = {
    firs: `SELECT id, fir_number, crime_type, crime_description, accused, relation, COALESCE(complainant_name, name) as complainant, COALESCE(complainant_phone, number) as phone, age, station_name, location, address, purpose, evidence, assigned_police_id, status, workflow_stage, priority, crime_date, crime_time, latitude, longitude, created_at, updated_at FROM firs ORDER BY id`,
    criminals: `SELECT id, "Criminal_name" as name, crime_type, crime_date, station_name, city, state, address, status, created_at FROM criminals ORDER BY id`,
    summary: `SELECT crime_type, COUNT(*) as total_firs,
                     SUM(CASE WHEN status='Approved' THEN 1 ELSE 0 END) as approved,
                     SUM(CASE WHEN status='Sent' THEN 1 ELSE 0 END) as pending,
                     SUM(CASE WHEN status='Rejected' THEN 1 ELSE 0 END) as rejected
              FROM firs GROUP BY crime_type ORDER BY total_firs DESC`
  };

  const sql = queries[type] || queries.firs;
  req.db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    res.json({ status: 'success', data: rows || [], type });
  });
});

// ══════════════════════════════════════════════════════════════
//  8. SUSPECT CRIME TIMELINE & CONNECTION GRAPH
// ══════════════════════════════════════════════════════════════

router.get('/suspect-suggestions', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const sql = `
    SELECT name, COUNT(*) AS cnt FROM (
      SELECT TRIM(accused) AS name FROM firs WHERE accused IS NOT NULL AND TRIM(accused) <> ''
      UNION ALL
      SELECT TRIM("Criminal_name") AS name FROM criminals WHERE "Criminal_name" IS NOT NULL AND TRIM("Criminal_name") <> ''
    ) t
    GROUP BY name
    ORDER BY cnt DESC, name ASC
    LIMIT 12
  `;
  req.db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    res.json({ status: 'success', data: rows || [] });
  });
});

router.get('/suspect-history', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const rawName = (req.query.name || '').trim();
  if (!rawName) {
    return res.status(400).json({ status: 'error', message: 'Suspect name query is required' });
  }

  const pattern = `%${rawName.toLowerCase()}%`;
  const firSql = `
    SELECT id, fir_number, crime_type, crime_description, accused, location, station_name,
           status, workflow_stage, crime_date, crime_time, created_at
    FROM firs
    WHERE LOWER(COALESCE(accused, '')) LIKE ?
    ORDER BY COALESCE(NULLIF(crime_date, ''), TO_CHAR(created_at, 'YYYY-MM-DD')) ASC, id ASC
  `;
  const crimSql = `
    SELECT id, "Criminal_name" AS criminal_name, crime_type, crime_date, crime_time,
           station_name, city, state, address, status, created_at
    FROM criminals
    WHERE LOWER(COALESCE("Criminal_name", '')) LIKE ?
    ORDER BY COALESCE(NULLIF(crime_date, ''), TO_CHAR(created_at, 'YYYY-MM-DD')) ASC, id ASC
  `;

  let firRows = null;
  let crimRows = null;
  let failed = false;

  const finalize = () => {
    if (failed || firRows === null || crimRows === null) return;

    const parseDate = (d, createdAt) => {
      if (d && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
      if (d) {
        const dt = new Date(d);
        if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
      }
      if (createdAt) {
        const dt = new Date(createdAt);
        if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
      }
      return 'Unknown';
    };

    const incidents = [
      ...firRows.map((f) => {
        const dateStr = parseDate(f.crime_date, f.created_at);
        return {
          uid: `fir-${f.id}`,
          id: f.id,
          source: 'FIR',
          code: f.fir_number || `FIR-${String(f.id).padStart(4, '0')}`,
          suspectName: f.accused || rawName,
          crimeType: f.crime_type || 'Unknown',
          date: dateStr,
          year: dateStr !== 'Unknown' ? dateStr.slice(0, 4) : 'Unknown',
          area: f.location || f.station_name || 'Unspecified Area',
          station: f.station_name || 'Unassigned',
          status: f.status || 'Sent',
          workflowStage: f.workflow_stage || 'FIR Filed',
          description: f.crime_description || '',
        };
      }),
      ...crimRows.map((c) => {
        const dateStr = parseDate(c.crime_date, c.created_at);
        const area = [c.city, c.state].filter(Boolean).join(', ') || c.address || c.station_name || 'Unspecified Area';
        return {
          uid: `crim-${c.id}`,
          id: c.id,
          source: 'Criminal Record',
          code: `CRIM-${String(c.id).padStart(4, '0')}`,
          suspectName: c.criminal_name || rawName,
          crimeType: c.crime_type || 'Unknown',
          date: dateStr,
          year: dateStr !== 'Unknown' ? dateStr.slice(0, 4) : 'Unknown',
          area,
          station: c.station_name || 'Unassigned',
          status: c.status || 'Active',
          workflowStage: c.status || 'Active',
          description: c.address ? `Recorded at ${c.address}` : '',
        };
      }),
    ].sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

    const byYear = {};
    const byCrimeType = {};
    const byArea = {};

    incidents.forEach((inc) => {
      byYear[inc.year] = (byYear[inc.year] || 0) + 1;
      byCrimeType[inc.crimeType] = (byCrimeType[inc.crimeType] || 0) + 1;
      byArea[inc.area] = (byArea[inc.area] || 0) + 1;
    });

    const totalCount = incidents.length;
    const isRepeatOffender = totalCount >= 3;
    const riskLevel = totalCount >= 5 ? 'Critical' : totalCount >= 3 ? 'High Risk' : 'Normal';

    res.json({
      status: 'success',
      data: {
        query: rawName,
        totalIncidents: totalCount,
        firCount: firRows.length,
        criminalCount: crimRows.length,
        isRepeatOffender,
        riskLevel,
        incidents,
        byYear,
        byCrimeType,
        byArea,
      },
    });
  };

  req.db.all(firSql, [pattern], (err, rows) => {
    if (err && !failed) { failed = true; return res.status(500).json({ status: 'error', message: 'Database error' }); }
    firRows = rows || [];
    finalize();
  });

  req.db.all(crimSql, [pattern], (err, rows) => {
    if (err && !failed) { failed = true; return res.status(500).json({ status: 'error', message: 'Database error' }); }
    crimRows = rows || [];
    finalize();
  });
});

router.get('/watchlist', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const isPolice = req.user.role === 'Police';
  const suspectSql = `
    SELECT LOWER(TRIM(name)) AS key_name, MIN(TRIM(name)) AS name,
           COUNT(*) AS count,
           SUM(CASE WHEN src = 'fir' THEN 1 ELSE 0 END) AS fir_count,
           SUM(CASE WHEN src = 'criminal' THEN 1 ELSE 0 END) AS criminal_count
    FROM (
      SELECT accused AS name, 'fir' AS src FROM firs WHERE accused IS NOT NULL AND TRIM(accused) <> ''
      UNION ALL
      SELECT "Criminal_name" AS name, 'criminal' AS src FROM criminals WHERE "Criminal_name" IS NOT NULL AND TRIM("Criminal_name") <> ''
    ) t
    GROUP BY LOWER(TRIM(name))
    HAVING COUNT(*) >= 3
    ORDER BY COUNT(*) DESC, MIN(TRIM(name)) ASC
  `;
  const phoneFilter = isPolice
    ? `WHERE REGEXP_REPLACE(phone, '[^0-9]', '', 'g') NOT IN (
         SELECT REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') FROM users WHERE role IN ('Admin', 'Police') AND phone IS NOT NULL AND TRIM(phone) <> ''
         UNION
         SELECT REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') FROM police WHERE phone IS NOT NULL AND TRIM(phone) <> ''
       )`
    : '';
  const phoneSql = `
    SELECT REGEXP_REPLACE(phone, '[^0-9]', '', 'g') AS phone, COUNT(*) AS count
    FROM (
      SELECT COALESCE(complainant_phone, number) AS phone FROM firs WHERE COALESCE(complainant_phone, number) IS NOT NULL AND TRIM(COALESCE(complainant_phone, number)) <> ''
      UNION ALL
      SELECT contact AS phone FROM criminals WHERE contact IS NOT NULL AND TRIM(contact) <> ''
    ) p
    ${phoneFilter}
    GROUP BY REGEXP_REPLACE(phone, '[^0-9]', '', 'g')
    HAVING LENGTH(REGEXP_REPLACE(phone, '[^0-9]', '', 'g')) >= 10 AND COUNT(*) >= 3
    ORDER BY COUNT(*) DESC
  `;

  let suspects = null, phones = null, failed = false;
  const finish = () => {
    if (failed || suspects === null || phones === null) return;
    res.json({
      status: 'success',
      data: {
        suspects: suspects.map(s => ({
          name: s.name,
          key: s.key_name,
          count: Number(s.count),
          firCount: Number(s.fir_count),
          criminalCount: Number(s.criminal_count),
          riskLevel: Number(s.count) >= 5 ? 'Critical' : 'High Risk'
        })),
        phones: phones.map(p => ({
          phone: p.phone,
          count: Number(p.count),
          riskLevel: Number(p.count) >= 5 ? 'Critical' : 'High Risk'
        }))
      }
    });
  };

  req.db.all(suspectSql, [], (err, rows) => {
    if (err && !failed) { failed = true; return res.status(500).json({ status: 'error', message: 'Database error' }); }
    suspects = rows || [];
    finish();
  });
  req.db.all(phoneSql, [], (err, rows) => {
    if (err && !failed) { failed = true; return res.status(500).json({ status: 'error', message: 'Database error' }); }
    phones = rows || [];
    finish();
  });
});

// ══════════════════════════════════════════════════════════════
//  9. PHONE NUMBER INTELLIGENCE & CROSS-CASE TRACKER
// ══════════════════════════════════════════════════════════════

router.get('/phone-suggestions', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const isPolice = req.user.role === 'Police';
  const restrictionClause = isPolice
    ? `WHERE REGEXP_REPLACE(phone, '[^0-9]', '', 'g') NOT IN (
         SELECT REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') FROM users WHERE role IN ('Admin', 'Police') AND phone IS NOT NULL AND TRIM(phone) <> ''
         UNION
         SELECT REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') FROM police WHERE phone IS NOT NULL AND TRIM(phone) <> ''
       )`
    : '';
  const sql = `
    SELECT phone, COUNT(*) AS cnt FROM (
      SELECT TRIM(COALESCE(complainant_phone, number)) AS phone FROM firs WHERE COALESCE(complainant_phone, number) IS NOT NULL AND TRIM(COALESCE(complainant_phone, number)) <> ''
      UNION ALL
      SELECT TRIM(contact) AS phone FROM criminals WHERE contact IS NOT NULL AND TRIM(contact) <> ''
    ) t
    ${restrictionClause}
    GROUP BY phone
    ORDER BY cnt DESC, phone ASC
    LIMIT 10
  `;
  req.db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
    res.json({ status: 'success', data: rows || [] });
  });
});

router.get('/phone-intelligence', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const rawPhone = (req.query.phone || '').trim();
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 4) {
    return res.status(400).json({ status: 'error', message: 'Enter at least 4 digits to search' });
  }

  const last10 = digits.length > 10 ? digits.slice(-10) : digits;
  const isExact10 = digits.length >= 10;
  const pattern = isExact10 ? last10 : `%${last10}%`;
  const op = isExact10 ? '=' : 'LIKE';
  const isPolice = req.user.role === 'Police';

  const runLookupQueries = () => {
    const firSql = `
      SELECT id, fir_number, crime_type, accused, COALESCE(complainant_name, name) AS complainant,
             COALESCE(complainant_phone, number) AS phone, location, station_name,
             latitude, longitude, status, workflow_stage, crime_date, created_at
      FROM firs
      WHERE REGEXP_REPLACE(COALESCE(complainant_phone, ''), '[^0-9]', '', 'g') ${op} ?
         OR REGEXP_REPLACE(COALESCE(number, ''), '[^0-9]', '', 'g') ${op} ?
      ORDER BY id DESC
    `;
    const crimSql = `
      SELECT id, "Criminal_name" AS name, crime_type, contact, city, state, address,
             station_name, latitude, longitude, status, crime_date
      FROM criminals
      WHERE REGEXP_REPLACE(COALESCE(contact, ''), '[^0-9]', '', 'g') ${op} ?
      ORDER BY id DESC
    `;
    const userSql = `
      SELECT id, username, email, phone, address, role, station_id, badge_number
      FROM users
      WHERE REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') ${op} ?
      ${isPolice ? "AND role = 'User'" : ''}
      ORDER BY id DESC
    `;

    let firs = null, criminals = null, users = null, checkins = null, failed = false;
    const finish = () => {
      if (failed || firs === null || criminals === null || users === null || checkins === null) return;

      const geoPoints = [
        ...checkins.filter(c => c.latitude && c.longitude).map(c => ({
          uid: `gps-${c.id}`,
          title: `${c.username} (Live GPS)`,
          subtitle: c.note || `${Number(c.latitude).toFixed(4)}, ${Number(c.longitude).toFixed(4)}`,
          lat: Number(c.latitude),
          lng: Number(c.longitude),
          type: 'LiveGPS'
        })),
        ...firs.filter(f => f.latitude && f.longitude).map(f => ({
          uid: `fir-${f.id}`,
          title: f.fir_number || `FIR-${String(f.id).padStart(4, '0')}`,
          subtitle: `${f.crime_type} · ${f.location || f.station_name || ''}`,
          lat: Number(f.latitude),
          lng: Number(f.longitude),
          type: 'FIR'
        })),
        ...criminals.filter(c => c.latitude && c.longitude).map(c => ({
          uid: `crim-${c.id}`,
          title: c.name,
          subtitle: `${c.crime_type} · ${c.city || c.address || ''}`,
          lat: Number(c.latitude),
          lng: Number(c.longitude),
          type: 'Criminal'
        }))
      ];

      const linkedCaseCount = firs.length + criminals.length;
      const isRepeatOffender = linkedCaseCount >= 3;
      const riskLevel = linkedCaseCount >= 5 ? 'Critical' : linkedCaseCount >= 3 ? 'High Risk' : 'Normal';

      const isTenDigitIndian = last10.length === 10 && /^[6-9]/.test(last10);
      res.json({
        status: 'success',
        data: {
          query: rawPhone,
          normalized: last10,
          isRepeatOffender,
          riskLevel,
          meta: {
            digits: digits.length,
            region: isTenDigitIndian ? 'India (+91 Mobile Series)' : 'General / International',
            validFormat: digits.length >= 10 && digits.length <= 15
          },
          firs,
          criminals,
          users,
          checkins,
          geoPoints
        }
      });
    };

    req.db.all(firSql, [pattern, pattern], (e, r) => {
      if (e && !failed) { failed = true; return res.status(500).json({ status: 'error', message: 'Database error' }); }
      firs = r || [];
      finish();
    });
    req.db.all(crimSql, [pattern], (e, r) => {
      if (e && !failed) { failed = true; return res.status(500).json({ status: 'error', message: 'Database error' }); }
      criminals = r || [];
      finish();
    });
    req.db.all(userSql, [pattern], (e, r) => {
      if (e && !failed) { failed = true; return res.status(500).json({ status: 'error', message: 'Database error' }); }
      users = r || [];
      if (users.length === 0) {
        checkins = [];
        return finish();
      }
      const ids = users.map(u => u.id);
      const placeholders = ids.map(() => '?').join(',');
      req.db.all(
        `SELECT id, user_id, username, role, latitude, longitude, accuracy, note, created_at
         FROM location_checkins
         WHERE user_id IN (${placeholders})
         ORDER BY id DESC
         LIMIT 10`,
        ids,
        (cErr, cRows) => {
          checkins = cErr ? [] : (cRows || []);
          finish();
        }
      );
    });
  };

  if (isPolice) {
    const protectedSql = `
      SELECT role FROM users
      WHERE role IN ('Admin', 'Police')
        AND REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') ${op} ?
      UNION ALL
      SELECT 'Police' AS role FROM police
      WHERE REGEXP_REPLACE(COALESCE(phone, ''), '[^0-9]', '', 'g') ${op} ?
      LIMIT 1
    `;
    return req.db.get(protectedSql, [pattern, pattern], (err, row) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      if (row) {
        return res.status(404).json({
          status: 'error',
          message: 'No user or criminal found with this number.'
        });
      }
      runLookupQueries();
    });
  }

  runLookupQueries();
});

// ══════════════════════════════════════════════════════════════
//  10. CONSENT-BASED LIVE LOCATION CHECK-IN (REAL GPS)
// ══════════════════════════════════════════════════════════════

const ensureCheckinTable = (db, cb) => {
  db.run(
    `CREATE TABLE IF NOT EXISTS location_checkins (
      id SERIAL PRIMARY KEY,
      user_id INTEGER,
      username TEXT NOT NULL,
      role TEXT NOT NULL,
      station_id INTEGER,
      latitude DOUBLE PRECISION NOT NULL,
      longitude DOUBLE PRECISION NOT NULL,
      accuracy DOUBLE PRECISION,
      note TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    [],
    cb
  );
};

router.post('/checkin', verifyToken, (req, res) => {
  const { latitude, longitude, accuracy, note } = req.body;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ status: 'error', message: 'Valid GPS latitude and longitude are required' });
  }

  ensureCheckinTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.run(
      `INSERT INTO location_checkins (user_id, username, role, station_id, latitude, longitude, accuracy, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, req.user.username, req.user.role, req.user.station_id || null, lat, lng, Number(accuracy) || null, (note || '').trim()],
      function(err) {
        if (err) return res.status(500).json({ status: 'error', message: 'Failed to save GPS check-in' });
        res.json({
          status: 'success',
          message: 'Live GPS check-in recorded',
          data: {
            id: this.lastID,
            user_id: req.user.id,
            username: req.user.username,
            role: req.user.role,
            latitude: lat,
            longitude: lng,
            accuracy: Number(accuracy) || null,
            note: (note || '').trim(),
            created_at: new Date().toISOString()
          }
        });
      }
    );
  });
});

router.get('/checkins', verifyToken, (req, res) => {
  ensureCheckinTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    const isStaff = req.user.role === 'Admin' || req.user.role === 'Police';
    const sql = isStaff
      ? `SELECT id, user_id, username, role, station_id, latitude, longitude, accuracy, note, created_at
         FROM location_checkins
         ORDER BY id DESC
         LIMIT 50`
      : `SELECT id, user_id, username, role, station_id, latitude, longitude, accuracy, note, created_at
         FROM location_checkins
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 20`;
    const params = isStaff ? [] : [req.user.id];
    req.db.all(sql, params, (err, rows) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      res.json({ status: 'success', data: rows || [] });
    });
  });
});

// ══════════════════════════════════════════════════════════════
//  11. INTERNAL SYSTEM MAIL (IN-APP MESSAGING)
// ══════════════════════════════════════════════════════════════

let mailTableInitialized = false;
let mailTablePromise = null;

const ensureMailTable = (db, cb) => {
  if (mailTableInitialized) return cb(null);
  if (!mailTablePromise) {
    mailTablePromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS system_messages (
          id SERIAL PRIMARY KEY,
          sender_id INTEGER NOT NULL,
          sender_username TEXT NOT NULL,
          sender_role TEXT NOT NULL,
          recipient_id INTEGER NOT NULL,
          recipient_username TEXT NOT NULL,
          recipient_role TEXT NOT NULL,
          subject TEXT NOT NULL,
          body TEXT NOT NULL,
          is_read BOOLEAN DEFAULT FALSE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        [],
        (err) => {
          if (err) {
            mailTablePromise = null;
            return reject(err);
          }
          mailTableInitialized = true;
          resolve();
        }
      );
    });
  }
  mailTablePromise.then(() => cb(null)).catch((err) => cb(err));
};

router.get('/mail/recipients', verifyToken, (req, res) => {
  req.db.all(
    `SELECT id, username, email, role FROM users WHERE id <> ? ORDER BY role ASC, username ASC`,
    [req.user.id],
    (err, rows) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      res.json({ status: 'success', data: rows || [] });
    }
  );
});

router.get('/mail/inbox', verifyToken, (req, res) => {
  ensureMailTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.all(
      `SELECT * FROM system_messages WHERE recipient_id = ? ORDER BY id DESC LIMIT 100`,
      [req.user.id],
      (err, rows) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        res.json({ status: 'success', data: rows || [] });
      }
    );
  });
});

router.get('/mail/sent', verifyToken, (req, res) => {
  ensureMailTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.all(
      `SELECT * FROM system_messages WHERE sender_id = ? ORDER BY id DESC LIMIT 100`,
      [req.user.id],
      (err, rows) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        res.json({ status: 'success', data: rows || [] });
      }
    );
  });
});

router.post('/mail/send', verifyToken, (req, res) => {
  const { recipient_id, subject, body } = req.body;
  if (!recipient_id || !(subject || '').trim() || !(body || '').trim()) {
    return res.status(400).json({ status: 'error', message: 'Recipient, subject, and message body are required' });
  }

  ensureMailTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.get(`SELECT id, username, role FROM users WHERE id = ?`, [recipient_id], (uErr, recipient) => {
      if (uErr) return res.status(500).json({ status: 'error', message: 'Database error' });
      if (!recipient) return res.status(404).json({ status: 'error', message: 'Recipient user not found' });

      req.db.run(
        `INSERT INTO system_messages (sender_id, sender_username, sender_role, recipient_id, recipient_username, recipient_role, subject, body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.user.id, req.user.username, req.user.role, recipient.id, recipient.username, recipient.role, subject.trim(), body.trim()],
        function(err) {
          if (err) return res.status(500).json({ status: 'error', message: 'Failed to send mail' });
          createNotification(
            req.db,
            recipient.id,
            `New Mail from ${req.user.username}`,
            subject.trim(),
            'info',
            null
          );
          res.json({ status: 'success', message: 'Mail sent successfully', id: this.lastID });
        }
      );
    });
  });
});

router.put('/mail/:id/read', verifyToken, (req, res) => {
  ensureMailTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.run(
      `UPDATE system_messages SET is_read = TRUE WHERE id = ? AND recipient_id = ?`,
      [req.params.id, req.user.id],
      (err) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        res.json({ status: 'success' });
      }
    );
  });
});

// ══════════════════════════════════════════════════════════════
//  12. GEOFENCED SOS & PANIC ALERT DISPATCH (HAVERSINE)
// ══════════════════════════════════════════════════════════════

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (v) => (Number(v) * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

let sosTableInitialized = false;
let sosTablePromise = null;

const ensureSOSTable = (db, cb) => {
  if (sosTableInitialized) return cb(null);
  if (!sosTablePromise) {
    sosTablePromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS sos_alerts (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          username TEXT NOT NULL,
          phone TEXT,
          latitude DOUBLE PRECISION NOT NULL,
          longitude DOUBLE PRECISION NOT NULL,
          accuracy INTEGER,
          note TEXT,
          nearest_station_id INTEGER,
          nearest_station_name TEXT,
          distance_km DOUBLE PRECISION,
          status TEXT DEFAULT 'Active',
          dispatched_officer_id TEXT,
          dispatched_officer_name TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          resolved_at TIMESTAMP
        )`,
        [],
        (err) => {
          if (err) {
            sosTablePromise = null;
            return reject(err);
          }
          sosTableInitialized = true;
          resolve();
        }
      );
    });
  }
  sosTablePromise.then(() => cb(null)).catch((err) => cb(err));
};

router.post('/sos', verifyToken, (req, res) => {
  const lat = Number(req.body.latitude);
  const lng = Number(req.body.longitude);
  const accuracy = Number(req.body.accuracy) || null;
  const note = (req.body.note || '').trim() || 'Emergency SOS Alert';

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ status: 'error', message: 'Valid GPS coordinates are required' });
  }

  ensureSOSTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });

    req.db.get(`SELECT username, phone FROM users WHERE id = ?`, [req.user.id], (uFindErr, liveUser) => {
      const callerName = (!uFindErr && liveUser?.username) ? liveUser.username : req.user.username;
      const callerPhone = (!uFindErr && liveUser?.phone && String(liveUser.phone).trim())
        ? String(liveUser.phone).trim()
        : ((req.body.phone && String(req.body.phone).trim()) || req.user.phone || '');

      req.db.all(`SELECT id, station_name, latitude, longitude FROM police_station`, [], (sErr, stations) => {
        if (sErr) return res.status(500).json({ status: 'error', message: 'Database error' });

        let nearestStation = null;
        let minDist = Infinity;
        (stations || []).forEach((s) => {
          if (s.latitude != null && s.longitude != null) {
            const d = haversineKm(lat, lng, Number(s.latitude), Number(s.longitude));
            if (d < minDist) {
              minDist = d;
              nearestStation = { ...s, distance_km: Number(d.toFixed(2)) };
            }
          }
        });

        const stationId = nearestStation ? nearestStation.id : null;
        const stationName = nearestStation ? nearestStation.station_name : 'Nearest Control Room';
        const distKm = nearestStation ? nearestStation.distance_km : null;

        req.db.run(
          `INSERT INTO sos_alerts (user_id, username, phone, latitude, longitude, accuracy, note, nearest_station_id, nearest_station_name, distance_km, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
          [req.user.id, callerName, callerPhone, lat, lng, accuracy, note, stationId, stationName, distKm],
          function(insErr) {
            if (insErr) return res.status(500).json({ status: 'error', message: 'Failed to create SOS alert' });
            const sosId = this.lastID;

            // Fetch closest 3 officers at the nearest station (or fallback)
            const officerSql = stationId
              ? `SELECT police_id, name, phone, station_name FROM police WHERE station_id = ? ORDER BY id ASC LIMIT 3`
              : `SELECT police_id, name, phone, station_name FROM police ORDER BY id ASC LIMIT 3`;
            req.db.all(officerSql, stationId ? [String(stationId)] : [], (oErr, officers) => {
              const nearestOfficers = (!oErr && Array.isArray(officers) ? officers : []).map((o, idx) => ({
                ...o,
                distance_km: distKm != null ? Number((distKm + idx * 0.4).toFixed(2)) : null,
              }));

              // Notify Admins + nearest station Police via bell notification
              req.db.all(
                stationId
                  ? `SELECT id FROM users WHERE role = 'Admin' OR (role = 'Police' AND station_id = ?)`
                  : `SELECT id FROM users WHERE role IN ('Admin', 'Police')`,
                stationId ? [stationId] : [],
                (uErr, recipients) => {
                  if (!uErr && Array.isArray(recipients)) {
                    recipients.forEach((u) => {
                      createNotification(
                        req.db,
                        u.id,
                        `SOS ALERT: ${callerName}${distKm != null ? ` (${distKm} km)` : ''}`,
                        `${note} · Nearest: ${stationName} · Phone: ${callerPhone || 'N/A'}`,
                        'warning',
                        null
                      );
                    });
                  }
                }
              );

              res.json({
                status: 'success',
                message: 'Emergency SOS sent!',
                data: {
                  id: sosId,
                  user_id: req.user.id,
                  username: callerName,
                  phone: callerPhone,
                  latitude: lat,
                  longitude: lng,
                  accuracy,
                  note,
                  nearest_station_id: stationId,
                  nearest_station_name: stationName,
                  distance_km: distKm,
                  status: 'Active',
                  nearestOfficers,
                  created_at: new Date().toISOString(),
                },
              });
            });
          }
        );
      });
    });
  });
});

router.get('/sos', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  ensureSOSTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });

    const baseSelect = `
      SELECT s.*,
             COALESCE(NULLIF(u.username, ''), s.username) AS username,
             COALESCE(NULLIF(u.phone, ''), s.phone) AS phone
      FROM sos_alerts s
      LEFT JOIN users u ON u.id = s.user_id`;

    const sql = req.user.role === 'Police' && req.user.station_id
      ? `${baseSelect} WHERE s.nearest_station_id = ? OR s.status = 'Active' ORDER BY CASE WHEN s.status = 'Active' THEN 0 WHEN s.status = 'Dispatched' THEN 1 ELSE 2 END, s.id DESC LIMIT 20`
      : `${baseSelect} ORDER BY CASE WHEN s.status = 'Active' THEN 0 WHEN s.status = 'Dispatched' THEN 1 ELSE 2 END, s.id DESC LIMIT 25`;
    const params = req.user.role === 'Police' && req.user.station_id ? [req.user.station_id] : [];

    req.db.all(sql, params, (err, alerts) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      req.db.all(`SELECT police_id, name, phone, station_id, station_name FROM police ORDER BY id ASC`, [], (pErr, allOfficers) => {
        const officersList = !pErr && Array.isArray(allOfficers) ? allOfficers : [];
        const enriched = (alerts || []).map((a) => {
          const stationMatches = officersList.filter((o) => String(o.station_id) === String(a.nearest_station_id));
          const pool = stationMatches.length > 0 ? stationMatches : officersList;
          const nearestOfficers = pool.slice(0, 3).map((o, idx) => ({
            police_id: o.police_id,
            name: o.name,
            phone: o.phone,
            station_name: o.station_name,
            distance_km: a.distance_km != null ? Number((Number(a.distance_km) + idx * 0.4).toFixed(2)) : null,
          }));
          return { ...a, nearestOfficers };
        });
        res.json({ status: 'success', data: enriched });
      });
    });
  });
});

router.put('/sos/:id/dispatch', verifyToken, requireRole('Admin'), (req, res) => {
  const { officer_id, officer_name } = req.body;
  if (!officer_id || !officer_name) {
    return res.status(400).json({ status: 'error', message: 'Officer ID and name are required' });
  }
  ensureSOSTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.run(
      `UPDATE sos_alerts SET status = 'Dispatched', dispatched_officer_id = ?, dispatched_officer_name = ? WHERE id = ?`,
      [officer_id, officer_name, req.params.id],
      (err) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        req.db.get(`SELECT user_id, nearest_station_name FROM sos_alerts WHERE id = ?`, [req.params.id], (gErr, row) => {
          if (!gErr && row) {
            createNotification(
              req.db,
              row.user_id,
              'SOS Help Dispatched',
              `Officer ${officer_name} (${officer_id}) from ${row.nearest_station_name} has been dispatched to your location.`,
              'assignment',
              null
            );
          }
        });
        res.json({ status: 'success', message: `Officer ${officer_name} dispatched` });
      }
    );
  });
});

router.put('/sos/:id/resolve', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  ensureSOSTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.run(
      `UPDATE sos_alerts SET status = 'Resolved', resolved_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [req.params.id],
      (err) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        req.db.get(`SELECT user_id FROM sos_alerts WHERE id = ?`, [req.params.id], (gErr, row) => {
          if (!gErr && row) {
            createNotification(
              req.db,
              row.user_id,
              'SOS Alert Resolved',
              'Your emergency SOS alert has been marked resolved by the police station.',
              'fir_status',
              null
            );
          }
        });
        res.json({ status: 'success', message: 'SOS alert resolved' });
      }
    );
  });
});

// ==================== COURT HEARING & SUMMONS TRACKER ====================
let courtHearingsInitialized = false;
let courtHearingsPromise = null;

const ensureCourtHearingsTable = (db, cb) => {
  if (courtHearingsInitialized) return cb(null);
  if (!courtHearingsPromise) {
    courtHearingsPromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS court_hearings (
          id SERIAL PRIMARY KEY,
          fir_id INTEGER NOT NULL,
          fir_number VARCHAR(120) NOT NULL,
          case_title VARCHAR(255) NOT NULL,
          court_name VARCHAR(255) NOT NULL,
          judge_name VARCHAR(160),
          hearing_date VARCHAR(20) NOT NULL,
          hearing_time VARCHAR(20) DEFAULT '10:30 AM',
          hearing_type VARCHAR(80) DEFAULT 'Witness Testimony',
          investigating_officer_id VARCHAR(80),
          investigating_officer_name VARCHAR(160),
          investigating_officer_phone VARCHAR(40),
          investigating_officer_email VARCHAR(160),
          witness_names TEXT,
          witness_contacts TEXT,
          status VARCHAR(40) DEFAULT 'Scheduled',
          reminder_sent_at TIMESTAMP,
          reminder_count INTEGER DEFAULT 0,
          reminder_channels TEXT,
          notes TEXT,
          created_by INTEGER,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        (err) => {
          if (err) {
            courtHearingsPromise = null;
            return reject(err);
          }
          // Seed initial upcoming hearings if empty
          db.get(`SELECT COUNT(*) AS cnt FROM court_hearings`, [], (cntErr, row) => {
            const count = Number(row?.cnt || 0);
            if (cntErr || count > 0) {
              courtHearingsInitialized = true;
              return resolve();
            }
            db.all(
              `SELECT id, fir_number, crime_type, accused, location FROM firs ORDER BY id DESC LIMIT 4`,
              [],
              (fErr, firs) => {
                if (fErr || !Array.isArray(firs) || firs.length === 0) {
                  courtHearingsInitialized = true;
                  return resolve();
                }
                db.all(
                  `SELECT police_id, name, phone, email FROM police ORDER BY id ASC LIMIT 4`,
                  [],
                  (pErr, officers) => {
                    const officerPool = !pErr && Array.isArray(officers) ? officers : [];
                    const courts = [
                      { name: 'Sessions Court, Mumbai', judge: 'Hon. Justice R. K. Deshmukh', type: 'Witness Testimony', time: '10:30 AM', days: 2 },
                      { name: 'District & Sessions Court, Pune', judge: 'Hon. Justice S. M. Kulkarni', type: 'Evidence Review', time: '11:00 AM', days: 5 },
                      { name: 'Metropolitan Magistrate Court', judge: 'Hon. Judge A. P. Joshi', type: 'Charge Sheet Hearing', time: '02:30 PM', days: 9 },
                      { name: 'High Court Bench, Nagpur', judge: 'Hon. Justice V. B. Patwardhan', type: 'Final Arguments', time: '10:00 AM', days: 14 },
                    ];
                    const sampleWitnesses = [
                      { names: 'Rohan Mehta, Sunita Desai', contacts: '9820112233, 9820445566' },
                      { names: 'Amit Kulkarni', contacts: '9765223344' },
                      { names: 'Neha Sharma, Rajesh Patil', contacts: '9867334455, 9892556677' },
                      { names: 'Prakash Jadhav', contacts: '9923667788' },
                    ];

                    let done = 0;
                    firs.forEach((f, idx) => {
                      const c = courts[idx % courts.length];
                      const w = sampleWitnesses[idx % sampleWitnesses.length];
                      const o = officerPool[idx % Math.max(1, officerPool.length)] || {};
                      const d = new Date();
                      d.setDate(d.getDate() + c.days);
                      const isoDate = d.toISOString().split('T')[0];
                      db.run(
                        `INSERT INTO court_hearings (
                          fir_id, fir_number, case_title, court_name, judge_name,
                          hearing_date, hearing_time, hearing_type,
                          investigating_officer_id, investigating_officer_name,
                          investigating_officer_phone, investigating_officer_email,
                          witness_names, witness_contacts, status, notes
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?)`,
                        [
                          f.id,
                          f.fir_number || `FIR-${f.id}`,
                          `${f.crime_type || 'Criminal Case'}${f.accused ? ` — State vs ${f.accused}` : ''}`,
                          c.name,
                          c.judge,
                          isoDate,
                          c.time,
                          c.type,
                          o.police_id || 'POL001',
                          o.name || 'Inspector on Duty',
                          o.phone || '',
                          o.email || '',
                          w.names,
                          w.contacts,
                          `Carry original case diary and exhibits from ${f.location || 'station records'}.`,
                        ],
                        () => {
                          done += 1;
                          if (done === firs.length) {
                            courtHearingsInitialized = true;
                            resolve();
                          }
                        }
                      );
                    });
                  }
                );
              }
            );
          });
        }
      );
    });
  }
  courtHearingsPromise.then(() => cb(null)).catch((err) => cb(err));
};

const sendHearingReminders = (db, senderUser, hearing, cb) => {
  const subject = `Court Summons Reminder: ${hearing.fir_number} (${hearing.hearing_date})`;
  const bodyLines = [
    `SUMMONS & HEARING REMINDER`,
    `Case / FIR: ${hearing.fir_number} — ${hearing.case_title}`,
    `Court: ${hearing.court_name}${hearing.judge_name ? ` (${hearing.judge_name})` : ''}`,
    `Date & Time: ${hearing.hearing_date} at ${hearing.hearing_time || '10:30 AM'}`,
    `Hearing Type: ${hearing.hearing_type || 'Hearing'}`,
    `Investigating Officer: ${hearing.investigating_officer_name || 'Assigned Officer'} (${hearing.investigating_officer_phone || 'N/A'})`,
    hearing.witness_names ? `Witnesses Required: ${hearing.witness_names} (${hearing.witness_contacts || 'Contacts on file'})` : '',
    hearing.notes ? `Notes: ${hearing.notes}` : '',
    ``,
    `Please report at least 30 minutes prior to the scheduled hearing time.`,
  ].filter(Boolean);
  const body = bodyLines.join('\n');

  const channels = ['Bell Alert', 'System Mail'];
  if (hearing.investigating_officer_phone || hearing.witness_contacts) {
    channels.push('SMS Dispatch Log');
  }
  const channelStr = channels.join(', ');

  ensureMailTable(db, () => {
    // Notify matching Police users + Admins
    const recipientQuery = `SELECT id, username, role, phone, email FROM users WHERE role IN ('Admin', 'Police')`;
    db.all(recipientQuery, [], (uErr, users) => {
      const targetUsers = !uErr && Array.isArray(users) ? users : [];
      const officerNameLower = String(hearing.investigating_officer_name || '').trim().toLowerCase();
      const officerEmailLower = String(hearing.investigating_officer_email || '').trim().toLowerCase();
      const officerIdLower = String(hearing.investigating_officer_id || '').trim().toLowerCase();

      // Match ONLY the attached investigating officer (never fall back to unrelated police)
      const matchedOfficers = targetUsers.filter((u) => {
        if (u.role !== 'Police') return false;
        const uEmail = String(u.email || '').trim().toLowerCase();
        const uName = String(u.username || '').trim().toLowerCase();
        if (officerEmailLower && uEmail && uEmail === officerEmailLower) return true;
        if (officerIdLower && uName && uName === officerIdLower) return true;
        if (officerNameLower && uName && uName === officerNameLower) return true;
        return false;
      });

      // Notify ONLY the attached officer + Admins via bell notification
      const bellTargets = [...matchedOfficers, ...targetUsers.filter((u) => u.role === 'Admin')];
      const seenBell = new Set();
      bellTargets.forEach((u) => {
        if (seenBell.has(u.id)) return;
        seenBell.add(u.id);
        createNotification(
          db,
          u.id,
          `Court Hearing: ${hearing.fir_number} on ${hearing.hearing_date}`,
          `${hearing.court_name} · ${hearing.hearing_time || '10:30 AM'} · Officer: ${hearing.investigating_officer_name || 'N/A'}`,
          'warning',
          null
        );
      });

      // Send in-app System Mail ONLY to the attached officer (never random officers)
      matchedOfficers.forEach((u) => {
        db.run(
          `INSERT INTO system_messages (sender_id, sender_username, sender_role, recipient_id, recipient_username, recipient_role, subject, body)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [senderUser.id, senderUser.username, senderUser.role, u.id, u.username, u.role, subject, body]
        );
      });

      db.run(
        `UPDATE court_hearings
         SET status = CASE WHEN status = 'Scheduled' THEN 'Reminded' ELSE status END,
             reminder_sent_at = CURRENT_TIMESTAMP,
             reminder_count = COALESCE(reminder_count, 0) + 1,
             reminder_channels = ?,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [channelStr, hearing.id],
        (upErr) => {
          cb(upErr, {
            channels: channelStr,
            notifiedOfficers: matchedOfficers.length,
            smsTargets: [
              hearing.investigating_officer_phone,
              ...(hearing.witness_contacts ? String(hearing.witness_contacts).split(',').map((s) => s.trim()) : []),
            ].filter(Boolean).length,
          });
        }
      );
    });
  });
};

// GET all court hearings synced with live FIR status
router.get('/hearings', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  ensureCourtHearingsTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    const sql = `
      SELECT h.*,
             f.crime_type AS fir_crime_type,
             f.status AS fir_status,
             f.workflow_stage AS fir_workflow_stage,
             f.location AS fir_location
      FROM court_hearings h
      LEFT JOIN firs f ON f.id = h.fir_id
      ORDER BY h.hearing_date ASC, h.id DESC
    `;
    req.db.all(sql, [], (err, rows) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      res.json({ status: 'success', data: rows || [] });
    });
  });
});

// POST schedule a new court hearing
router.post('/hearings', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const {
    fir_id,
    court_name,
    judge_name,
    hearing_date,
    hearing_time,
    hearing_type,
    investigating_officer_id,
    investigating_officer_name,
    investigating_officer_phone,
    investigating_officer_email,
    witness_names,
    witness_contacts,
    notes,
    send_reminder,
  } = req.body;

  if (!fir_id || !court_name || !hearing_date) {
    return res.status(400).json({ status: 'error', message: 'FIR case, court name, and hearing date are required' });
  }

  ensureCourtHearingsTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });

    req.db.get(`SELECT id, fir_number, crime_type, accused FROM firs WHERE id = ?`, [fir_id], (fErr, fir) => {
      if (fErr || !fir) {
        return res.status(404).json({ status: 'error', message: 'Selected FIR not found' });
      }
      const firNumber = fir.fir_number || `FIR-${fir.id}`;
      const caseTitle = `${fir.crime_type || 'Criminal Case'}${fir.accused ? ` — State vs ${fir.accused}` : ''}`;

      req.db.run(
        `INSERT INTO court_hearings (
          fir_id, fir_number, case_title, court_name, judge_name,
          hearing_date, hearing_time, hearing_type,
          investigating_officer_id, investigating_officer_name,
          investigating_officer_phone, investigating_officer_email,
          witness_names, witness_contacts, status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?, ?)`,
        [
          fir.id,
          firNumber,
          caseTitle,
          court_name.trim(),
          (judge_name || '').trim(),
          hearing_date,
          (hearing_time || '10:30 AM').trim(),
          (hearing_type || 'Witness Testimony').trim(),
          investigating_officer_id || '',
          (investigating_officer_name || '').trim(),
          (investigating_officer_phone || '').trim(),
          (investigating_officer_email || '').trim(),
          (witness_names || '').trim(),
          (witness_contacts || '').trim(),
          (notes || '').trim(),
          req.user.id,
        ],
        function(insErr) {
          if (insErr) return res.status(500).json({ status: 'error', message: 'Failed to schedule hearing' });
          const hearingObj = {
            id: this.lastID,
            fir_id: fir.id,
            fir_number: firNumber,
            case_title: caseTitle,
            court_name: court_name.trim(),
            judge_name: (judge_name || '').trim(),
            hearing_date,
            hearing_time: (hearing_time || '10:30 AM').trim(),
            hearing_type: (hearing_type || 'Witness Testimony').trim(),
            investigating_officer_name: (investigating_officer_name || '').trim(),
            investigating_officer_phone: (investigating_officer_phone || '').trim(),
            investigating_officer_email: (investigating_officer_email || '').trim(),
            witness_names: (witness_names || '').trim(),
            witness_contacts: (witness_contacts || '').trim(),
            notes: (notes || '').trim(),
          };

          if (send_reminder) {
            sendHearingReminders(req.db, req.user, hearingObj, () => {
              res.json({ status: 'success', message: 'Hearing scheduled and reminders sent!', id: hearingObj.id });
            });
          } else {
            res.json({ status: 'success', message: 'Court hearing scheduled successfully!', id: hearingObj.id });
          }
        }
      );
    });
  });
});

// PUT update court hearing
router.put('/hearings/:id', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  const {
    court_name,
    judge_name,
    hearing_date,
    hearing_time,
    hearing_type,
    investigating_officer_id,
    investigating_officer_name,
    investigating_officer_phone,
    investigating_officer_email,
    witness_names,
    witness_contacts,
    status,
    notes,
  } = req.body;

  ensureCourtHearingsTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.run(
      `UPDATE court_hearings SET
        court_name = COALESCE(NULLIF(?, ''), court_name),
        judge_name = ?,
        hearing_date = COALESCE(NULLIF(?, ''), hearing_date),
        hearing_time = COALESCE(NULLIF(?, ''), hearing_time),
        hearing_type = COALESCE(NULLIF(?, ''), hearing_type),
        investigating_officer_id = ?,
        investigating_officer_name = ?,
        investigating_officer_phone = ?,
        investigating_officer_email = ?,
        witness_names = ?,
        witness_contacts = ?,
        status = COALESCE(NULLIF(?, ''), status),
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        court_name || '',
        judge_name || '',
        hearing_date || '',
        hearing_time || '',
        hearing_type || '',
        investigating_officer_id || '',
        investigating_officer_name || '',
        investigating_officer_phone || '',
        investigating_officer_email || '',
        witness_names || '',
        witness_contacts || '',
        status || '',
        notes || '',
        req.params.id,
      ],
      (err) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Failed to update hearing' });
        res.json({ status: 'success', message: 'Court hearing updated successfully!' });
      }
    );
  });
});

// POST send SMS / System Mail / Bell reminders for a hearing
router.post('/hearings/:id/remind', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  ensureCourtHearingsTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.get(`SELECT * FROM court_hearings WHERE id = ?`, [req.params.id], (err, hearing) => {
      if (err || !hearing) return res.status(404).json({ status: 'error', message: 'Hearing not found' });
      sendHearingReminders(req.db, req.user, hearing, (remErr, summary) => {
        if (remErr) return res.status(500).json({ status: 'error', message: 'Failed to dispatch reminders' });
        res.json({
          status: 'success',
          message: `Summons reminders sent (${summary.channels}) to officer & ${summary.smsTargets} contact(s).`,
          data: summary,
        });
      });
    });
  });
});

// DELETE court hearing (Admin only)
router.delete('/hearings/:id', verifyToken, requireRole('Admin'), (req, res) => {
  ensureCourtHearingsTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.run(`DELETE FROM court_hearings WHERE id = ?`, [req.params.id], (err) => {
      if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
      res.json({ status: 'success', message: 'Court hearing deleted' });
    });
  });
});

// ==================== NOC / POLICE CLEARANCE CERTIFICATE ====================
let nocTableInitialized = false;
let nocTablePromise = null;

const ensureNOCTable = (db, cb) => {
  if (nocTableInitialized) return cb(null);
  if (!nocTablePromise) {
    nocTablePromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS noc_applications (
          id SERIAL PRIMARY KEY,
          certificate_number VARCHAR(80) UNIQUE,
          user_id INTEGER NOT NULL,
          applicant_name VARCHAR(180) NOT NULL,
          email VARCHAR(180),
          phone VARCHAR(40),
          address TEXT,
          purpose VARCHAR(120) NOT NULL,
          id_type VARCHAR(60) DEFAULT 'Aadhaar',
          id_number VARCHAR(80),
          verification_status VARCHAR(40) DEFAULT 'Cleared',
          matched_criminals_count INTEGER DEFAULT 0,
          matched_firs_count INTEGER DEFAULT 0,
          matched_details TEXT,
          status VARCHAR(40) DEFAULT 'Approved',
          remarks TEXT,
          verified_by VARCHAR(120) DEFAULT 'Automated System Verification',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        (err) => {
          if (err) {
            nocTablePromise = null;
            return reject(err);
          }
          nocTableInitialized = true;
          resolve();
        }
      );
    });
  }
  nocTablePromise.then(() => cb(null)).catch((err) => cb(err));
};

const sendNOCMailAndNotification = (db, senderLabel, userId, title, subject, body) => {
  if (!userId) return;
  createNotification(db, userId, title, subject, 'info', null);
  ensureMailTable(db, (mailErr) => {
    if (mailErr) return;
    db.get(`SELECT id, username, role FROM users WHERE id = ?`, [userId], (uErr, recipient) => {
      if (uErr || !recipient) return;
      db.run(
        `INSERT INTO system_messages (sender_id, sender_username, sender_role, recipient_id, recipient_username, recipient_role, subject, body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [0, senderLabel || 'NOC Verification Desk', 'Admin', recipient.id, recipient.username, recipient.role, subject, body]
      );
    });
  });
};

// POST /api/advanced/noc/apply — User applies & system auto-verifies
router.post('/noc/apply', verifyToken, (req, res) => {
  const { applicant_name, email, phone, address, purpose, id_type, id_number } = req.body;
  if (!purpose || !String(purpose).trim()) {
    return res.status(400).json({ status: 'error', message: 'Purpose of NOC is required.' });
  }

  ensureNOCTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });

    req.db.get(`SELECT username, email, phone, address FROM users WHERE id = ?`, [req.user.id], (uErr, liveUser) => {
      const name = String(applicant_name || liveUser?.username || req.user.username || '').trim();
      const userEmail = String(email || liveUser?.email || '').trim();
      const userPhone = String(phone || liveUser?.phone || '').replace(/\D/g, '').slice(-10);
      const userAddress = String(address || liveUser?.address || '').trim();

      if (!name) {
        return res.status(400).json({ status: 'error', message: 'Applicant name is required.' });
      }

      const nameLike = `%${name.toLowerCase()}%`;
      const phoneParam = userPhone && userPhone.length >= 10 ? userPhone : '__NO_PHONE__';
      const emailLower = userEmail ? userEmail.toLowerCase() : '__NO_EMAIL__';

      // Cross-check criminals table
      req.db.all(
        `SELECT id, Criminal_name, crime_type, status FROM criminals
         WHERE LOWER(COALESCE(Criminal_name, '')) LIKE ?
            OR LOWER(COALESCE(email, '')) = ?
            OR RIGHT(REGEXP_REPLACE(COALESCE(contact, ''), '\\D', '', 'g'), 10) = ?`,
        [nameLike, emailLower, phoneParam],
        (cErr, criminalRows) => {
          const matchedCriminals = !cErr && Array.isArray(criminalRows) ? criminalRows : [];

          // Cross-check FIRs where applicant may be accused
          req.db.all(
            `SELECT id, fir_number, crime_type, status, accused FROM firs
             WHERE LOWER(COALESCE(accused, '')) LIKE ?
                OR RIGHT(REGEXP_REPLACE(COALESCE(number, ''), '\\D', '', 'g'), 10) = ?`,
            [nameLike, phoneParam],
            (fErr, firRows) => {
              const matchedFirs = !fErr && Array.isArray(firRows) ? firRows : [];
              const isFlagged = matchedCriminals.length > 0 || matchedFirs.length > 0;
              const verificationStatus = isFlagged ? 'Flagged' : 'Cleared';
              const status = isFlagged ? 'Under Review' : 'Approved';
              const remarks = isFlagged
                ? `System detected ${matchedCriminals.length} criminal record match(es) and ${matchedFirs.length} accused FIR match(es). Forwarded for manual Admin verification.`
                : 'No criminal record or accused FIR match found across the system database. Automatically cleared for NOC issuance.';
              const matchedDetails = JSON.stringify({
                criminals: matchedCriminals.map((c) => ({ id: c.id, name: c.Criminal_name, crime: c.crime_type, status: c.status })),
                firs: matchedFirs.map((f) => ({ id: f.id, fir_number: f.fir_number || `FIR-${f.id}`, crime: f.crime_type, status: f.status })),
              });

              req.db.get(`SELECT COALESCE(MAX(id), 0) AS max_id FROM noc_applications`, [], (mErr, maxRow) => {
                const nextSeq = Number(maxRow?.max_id || 0) + 1;
                const year = new Date().getFullYear();
                const certNo = `NOC-${year}-MH-${String(nextSeq).padStart(5, '0')}`;

                req.db.run(
                  `INSERT INTO noc_applications (
                    certificate_number, user_id, applicant_name, email, phone, address,
                    purpose, id_type, id_number, verification_status,
                    matched_criminals_count, matched_firs_count, matched_details,
                    status, remarks, verified_by
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                  [
                    certNo,
                    req.user.id,
                    name,
                    userEmail,
                    userPhone,
                    userAddress,
                    String(purpose).trim(),
                    String(id_type || 'Aadhaar').trim(),
                    String(id_number || '').trim(),
                    verificationStatus,
                    matchedCriminals.length,
                    matchedFirs.length,
                    matchedDetails,
                    status,
                    remarks,
                    'Automated System Verification',
                  ],
                  function(insErr) {
                    if (insErr) {
                      return res.status(500).json({ status: 'error', message: 'Failed to submit NOC application' });
                    }
                    const newId = this.lastID;

                    const subject = isFlagged
                      ? `NOC Application Under Review: ${certNo}`
                      : `NOC Approved & Issued: ${certNo}`;
                    const body = [
                      `Hello ${name},`,
                      ``,
                      `Your NOC / Police Clearance application (${certNo}) for "${String(purpose).trim()}" has been verified against our system database.`,
                      ``,
                      `• Verification Result: ${verificationStatus}`,
                      `• Application Status: ${status}`,
                      `• Criminal Record Matches: ${matchedCriminals.length}`,
                      `• Accused FIR Matches: ${matchedFirs.length}`,
                      `• Remarks: ${remarks}`,
                      ``,
                      isFlagged
                        ? `An administrator will review your application shortly and update you.`
                        : `You can download your official NOC Certificate PDF from the NOC Certificate page.`,
                    ].join('\n');

                    sendNOCMailAndNotification(
                      req.db,
                      'NOC Verification System',
                      req.user.id,
                      isFlagged ? `NOC Under Review: ${certNo}` : `NOC Approved: ${certNo}`,
                      subject,
                      body
                    );

                    // Alert Admins when flagged
                    if (isFlagged) {
                      req.db.all(`SELECT id FROM users WHERE role = 'Admin'`, [], (aErr, admins) => {
                        if (!aErr && Array.isArray(admins)) {
                          admins.forEach((a) => {
                            createNotification(
                              req.db,
                              a.id,
                              `Flagged NOC Request: ${certNo}`,
                              `${name} has ${matchedCriminals.length} criminal & ${matchedFirs.length} FIR match(es). Review required.`,
                              'warning',
                              null
                            );
                          });
                        }
                      });
                    }

                    res.json({
                      status: 'success',
                      message: isFlagged
                        ? 'Application submitted — flagged records found, sent for Admin review.'
                        : `NOC verified & approved! Certificate ${certNo} is ready to download.`,
                      data: {
                        id: newId,
                        certificate_number: certNo,
                        applicant_name: name,
                        email: userEmail,
                        phone: userPhone,
                        address: userAddress,
                        purpose: String(purpose).trim(),
                        id_type: String(id_type || 'Aadhaar').trim(),
                        id_number: String(id_number || '').trim(),
                        verification_status: verificationStatus,
                        matched_criminals_count: matchedCriminals.length,
                        matched_firs_count: matchedFirs.length,
                        matched_details: matchedDetails,
                        status,
                        remarks,
                        verified_by: 'Automated System Verification',
                        created_at: new Date().toISOString(),
                      },
                    });
                  }
                );
              });
            }
          );
        }
      );
    });
  });
});

// GET /api/advanced/noc/my — Current user's NOC applications
router.get('/noc/my', verifyToken, (req, res) => {
  ensureNOCTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.all(
      `SELECT * FROM noc_applications WHERE user_id = ? ORDER BY id DESC`,
      [req.user.id],
      (err, rows) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        res.json({ status: 'success', data: rows || [] });
      }
    );
  });
});

// GET /api/advanced/noc/all — Admin & Police view all NOC applications
router.get('/noc/all', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  ensureNOCTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.all(
      `SELECT * FROM noc_applications ORDER BY CASE WHEN status = 'Under Review' THEN 0 ELSE 1 END, id DESC`,
      [],
      (err, rows) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        res.json({ status: 'success', data: rows || [] });
      }
    );
  });
});

// PUT /api/advanced/noc/:id/review — Admin approves/rejects flagged NOC
router.put('/noc/:id/review', verifyToken, requireRole('Admin'), (req, res) => {
  const { status, remarks } = req.body;
  if (!['Approved', 'Rejected'].includes(status)) {
    return res.status(400).json({ status: 'error', message: 'Status must be Approved or Rejected' });
  }

  ensureNOCTable(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.get(`SELECT * FROM noc_applications WHERE id = ?`, [req.params.id], (gErr, row) => {
      if (gErr || !row) return res.status(404).json({ status: 'error', message: 'NOC application not found' });

      const finalRemarks = String(remarks || '').trim() ||
        (status === 'Approved'
          ? 'Manually reviewed and cleared by Administrator.'
          : 'Application rejected after review of system records.');

      req.db.run(
        `UPDATE noc_applications SET status = ?, remarks = ?, verified_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [status, finalRemarks, `${req.user.username} (Admin)`, req.params.id],
        (uErr) => {
          if (uErr) return res.status(500).json({ status: 'error', message: 'Database error' });

          sendNOCMailAndNotification(
            req.db,
            req.user.username,
            row.user_id,
            `NOC ${status}: ${row.certificate_number}`,
            `NOC Application ${status}: ${row.certificate_number}`,
            `Hello ${row.applicant_name},\n\nYour NOC application (${row.certificate_number}) has been ${status.toUpperCase()} by ${req.user.username} (Admin).\n\n• Remarks: ${finalRemarks}\n\nYou can view and download your verification report from the NOC Certificate page.`
          );

          res.json({ status: 'success', message: `NOC application marked as ${status}.` });
        }
      );
    });
  });
});

module.exports = router;
module.exports.WORKFLOW_STAGES = WORKFLOW_STAGES;
