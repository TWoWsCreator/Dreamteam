export async function holdResponse(page, path) {
  let capture, resume, finish
  const started = new Promise((resolve) => { capture = resolve })
  const released = new Promise((resolve) => { resume = resolve })
  const finished = new Promise((resolve) => { finish = resolve })

  await page.route('**' + path, async (route) => {
    try {
      const response = await route.fetch()
      capture(response)
      await released
      await route.fulfill({ response })
    } finally {
      finish()
    }
  }, { times: 1 })

  return { started, release: async () => { resume(); await finished } }
}
