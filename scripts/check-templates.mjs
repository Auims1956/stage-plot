import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const templates = await server.ssrLoadModule('/src/templates.ts')
const geometry = await server.ssrLoadModule('/src/geometry.ts')
const factory = await server.ssrLoadModule('/src/factory.ts')
const model = await server.ssrLoadModule('/src/model.ts')

let failed = false
for (const template of templates.BUILTIN_TEMPLATES) {
  const plot = template.build(factory.FACTORY_SPECS)
  const warnings = geometry.warningsFor(plot.placements, plot.specs)
  const mismatches = model.labelMismatches(plot)
  const line = `${template.name}: ${plot.stage.width} x ${plot.stage.depth} ft, ${warnings.length} spacing, ${mismatches.length} label`
  console.log(line)
  for (const warning of warnings) {
    const player = plot.placements.find((p) => p.id === warning.id)
    console.log(`  spacing ${player?.section ?? warning.id}: ${warning.reason}`)
  }
  for (const mismatch of mismatches) {
    console.log(`  label ${mismatch.section} nearest ${mismatch.nearest || 'none'} (${mismatch.distance.toFixed(1)} ft)`)
  }
  if (warnings.length || mismatches.length) failed = true
}

await server.close()
if (failed) process.exit(1)
