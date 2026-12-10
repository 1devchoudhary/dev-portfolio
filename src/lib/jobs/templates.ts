/** Fills {name} {role} {company} {platform} in a message template. Safe to use on the client. */
export function fillTemplate(template: string, job: { title: string; company: string; platform: string }, name: string) {
  return template
    .replaceAll("{name}", name.split(" ")[0] || "there")
    .replaceAll("{role}", job.title)
    .replaceAll("{company}", job.company || "your company")
    .replaceAll("{platform}", job.platform);
}
