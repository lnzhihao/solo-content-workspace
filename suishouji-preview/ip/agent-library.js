const workflowSkillNames = new Map(AssistantSkills.map(skill => [skill.code, skill.name]));
function workflowGuide(agent) {
  return [agent.prompt, '所需材料：'+agent.inputs, '按任务需要选用 Skill：',
    ...agent.links.map(link => '$'+link.code+' · '+link.use)].join('\n');
}
function workflowLinks(agent) {
  return '<section class="agent-skills"><h3>会用到的技能</h3>'+agent.links.map(link =>
    '<div><button type="button" data-related-skill="'+esc(link.code)+'">'+esc(workflowSkillNames.get(link.code))+
    '</button><p>'+esc(link.use)+'</p></div>').join('')+'</section>';
}
