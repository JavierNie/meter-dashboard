import { existsSync, readFileSync, statSync } from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8')

// 1. Ensure no actual passwords are hardcoded in the public static HTML
assert.ok(!html.includes('nzh401160'), 'MQTT password must NOT be hardcoded in static HTML')
assert.ok(!html.includes('fwrhg7jt5ynp'), 'Wi-Fi password must NOT be hardcoded in static HTML')
assert.ok(html.includes('value="wss://k15b8cbe.ala.cn-hangzhou.emqxsl.cn:8084/mqtt"'), 'WSS broker URL defaults to port 8084')

// 2. Verify GitHub Pages static bundle assets
assert.ok(existsSync(new URL('./.nojekyll', import.meta.url)), '.nojekyll file must exist for GitHub Pages')
const vendorUrl = new URL('./vendor/mqtt.min.js', import.meta.url)
assert.ok(existsSync(vendorUrl), 'vendor/mqtt.min.js must exist')
assert.ok(statSync(vendorUrl).size > 50000, 'vendor/mqtt.min.js must be non-empty bundle')
new vm.Script(readFileSync(vendorUrl, 'utf8'))
assert.ok(html.includes('./vendor/mqtt.min.js'), 'index.html must prioritize local ./vendor/mqtt.min.js')

// 3. Verify full inline script syntax parses cleanly
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/)
assert.ok(scriptMatch, 'Inline <script> tag must exist')
new vm.Script(scriptMatch[1])

// 4. Extract and unit-test processTelemetry core
const coreMatch = scriptMatch[1].match(/\/\* METER_CORE_START \*\/([\s\S]*?)\/\* METER_CORE_END \*\//)
assert.ok(coreMatch, 'METER_CORE markers must exist')
const processTelemetry = vm.runInNewContext(`(function(){${coreMatch[1]}\nreturn processTelemetry;})()`)

let state = { latest: null, history: [], cumulativeKwh: 0, costCny: 0 }
const base = {
  device_id: 'meter01', boot_id: 'boot-a', seq: 1, uptime_ms: 1000,
  sensor_enabled: true, sensor_mode: 'adc_step', gate: 'idle', test_led_hz: 1, input_level: 1,
  pulse_total: 0, imp_per_kwh: 1600, energy_kwh: 0,
  power_w: null, power_valid: false, last_interval_ms: null, last_pulse_age_ms: null,
  counter_scope: 'boot', sample_time: null, time_valid: false,
  adc_mv: 620, adc_base_mv: 640, adc_pp_mv: 45, adc_atten_db: 2, adc_step_mv: 60
}

const r1 = processTelemetry(state, JSON.stringify(base))
assert.equal(r1.ok, true, 'valid string telemetry accepted')
assert.equal(r1.record.gate, 'idle')
assert.equal(r1.record.test_led_hz, 1)
assert.equal(r1.record.adc_mv, 620)
state = r1.state

assert.equal(processTelemetry(state, base).ok, false, 'duplicate seq rejected')

// Peak hour in Shanghai (UTC 06:00 -> CST 14:00) + high power alert
const peak = {
  ...base, gate: 'run', seq: 2, uptime_ms: 12000, pulse_total: 1600, energy_kwh: 1.0,
  power_w: 2400, power_valid: true, last_interval_ms: 937.5, last_pulse_age_ms: 500,
  sample_time: '2026-12-03T06:00:00Z', time_valid: true
}
const r2 = processTelemetry(state, peak)
assert.equal(r2.ok, true)
assert.equal(r2.record.tariff_period, 'peak')
assert.equal(r2.record.alert_level, 'high_power')
assert.ok(Math.abs(r2.record.cumulative_energy_kwh - 1.0) < 1e-6)
assert.ok(Math.abs(r2.record.estimated_cost_cny - 0.617) < 1e-6)
state = r2.state

assert.equal(processTelemetry(state, { ...peak, seq: 3, pulse_total: 100, energy_kwh: 100 / 1600 }).ok, false, 'same-boot rollback rejected')
assert.equal(processTelemetry(state, 'not-json').ok, false, 'invalid JSON rejected')

// Valley hour after reboot/gate reset (UTC 15:00 -> CST 23:00)
const valley = {
  ...base, boot_id: 'boot-b', gate: 'run', seq: 1, uptime_ms: 5000, pulse_total: 1600, energy_kwh: 1.0,
  power_w: 450, power_valid: true, last_interval_ms: 5000, last_pulse_age_ms: 1000,
  sample_time: '2026-12-03T15:00:00Z', time_valid: true
}
const r3 = processTelemetry(state, valley)
assert.equal(r3.ok, true)
assert.equal(r3.record.device_restarted, true)
assert.equal(r3.record.tariff_period, 'valley')
assert.equal(r3.record.alert_level, 'normal')
assert.ok(Math.abs(r3.record.cumulative_energy_kwh - 2.0) < 1e-6)
assert.ok(Math.abs(r3.record.estimated_cost_cny - (0.617 + 0.307)) < 1e-6)

console.log('PASS: GitHub Pages bundle, syntax, zero-hardcoded-secrets check, and telemetry core tests')
