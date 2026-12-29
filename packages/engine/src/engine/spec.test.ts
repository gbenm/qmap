import fs from "fs"
import path from "path"
import { createQmap } from "."

const spec = path.join(__dirname, "../../../../spec")
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { run } = require(path.join(spec, "run.cjs"))
const cases: any[] = JSON.parse(fs.readFileSync(path.join(spec, "cases.json"), "utf8"))

test.each(cases.map(test => [test.name, test]))("%s", (_, test) => {
  const { output, error, includes, unknownFields } = test
  expect(run(createQmap, test)).toEqual({
    ...(error === undefined ? { output } : { error }),
    ...(includes && { includes }),
    ...(unknownFields && { unknownFields })
  })
})
