/** LynkProj (query-proj): a finding becomes a task in the project the business chose, by the person who asked and only with their right
 *  there. The same finding is asked once: a second time gives the task that is still open. */
export function qyProjDoor(port, at) {
    return (title, by) => {
        const name = title.trim(), open = port.tasks.find((x) => x.project === at.project && x.wbs === at.wbs && x.name === name && !x.done);
        if (open)
            return open.id;
        const r = port.addTask({ project: at.project, wbs: at.wbs, name, days: at.days ?? 1 }, by);
        return r.ok ? r.id : null;
    };
}
/** Whether a task made from a finding is still to be done. */
export const qyProjOpen = (port) => (id) => port.tasks.some((x) => x.id === id && !x.done);
