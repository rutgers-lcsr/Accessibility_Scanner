'use client';
import { useAlerts } from '@/providers/Alerts';
import { useUser } from '@/providers/User';
import { Button, Input, Modal } from 'antd';
import Link from 'next/link';
import { useState } from 'react';

type FixSkill = { name: string; key_variable: string; skill: string; install: string };

// Hands the owner an agent skill (SKILL.md) for this website: a coding agent working in
// the site's repository reads the findings from the API, fixes them in the source, and
// asks for a new scan to confirm.
function FixWithAgentButton({ websiteId }: { websiteId: number }) {
    const { handlerUserApiRequest } = useUser();
    const { addAlert } = useAlerts();
    const [data, setData] = useState<FixSkill | null>(null);

    const open = async () => {
        try {
            setData(await handlerUserApiRequest<FixSkill>(`/api/websites/${websiteId}/skill/`));
        } catch (e) {
            addAlert('Could not build the skill: ' + (e as Error).message, 'error');
        }
    };

    const copy = async (text: string, what: string) => {
        try {
            await navigator.clipboard.writeText(text);
            addAlert(`${what} copied`, 'success');
        } catch {
            addAlert('Copy failed; select the text and copy it by hand', 'error');
        }
    };

    const download = () => {
        const url = URL.createObjectURL(new Blob([data?.skill ?? ''], { type: 'text/markdown' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'SKILL.md';
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <>
            <Button onClick={open}>Fix with an AI agent</Button>
            <Modal
                open={data !== null}
                title="Fix with an AI agent"
                width={900}
                onCancel={() => setData(null)}
                footer={[
                    <Button key="download" type="primary" onClick={download}>
                        Download SKILL.md
                    </Button>,
                    <Button key="copy" onClick={() => copy(data?.skill ?? '', 'Skill')}>
                        Copy skill
                    </Button>,
                    <Button key="close" onClick={() => setData(null)}>
                        Close
                    </Button>,
                ]}
            >
                {data && (
                    <>
                        <p style={{ marginBottom: 12 }} className="text-sm text-gray-700">
                            This skill tells a coding agent (Claude Code, or any agent that reads
                            a SKILL.md or pasted instructions) how to read this website&apos;s
                            findings, fix them in the site&apos;s source, and confirm with a new
                            scan. The agent needs the repository that holds the site&apos;s source;
                            it cannot fix content kept only in a CMS.
                        </p>
                        <ol
                            style={{ marginBottom: 12, paddingLeft: 20 }}
                            className="list-decimal space-y-2 text-sm"
                        >
                            <li>
                                Create an API key in{' '}
                                <Link href="/settings" className="underline">
                                    Settings, API Keys
                                </Link>{' '}
                                and export it in your terminal as{' '}
                                <code>{data.key_variable}</code>. Do not save it in the
                                repository.
                            </li>
                            <li>
                                In the site&apos;s repository, install the skill with this command,
                                or download it below and save it as{' '}
                                <code>.claude/skills/{data.name}/SKILL.md</code>:
                                <div className="mt-1 flex items-start gap-2">
                                    <pre className="m-0 flex-1 overflow-auto rounded bg-gray-100 p-2 text-xs whitespace-pre-wrap">
                                        {data.install}
                                    </pre>
                                    <Button
                                        size="small"
                                        onClick={() => copy(data.install, 'Command')}
                                    >
                                        Copy command
                                    </Button>
                                </div>
                            </li>
                            <li>
                                Ask your agent to &ldquo;fix the accessibility issues on this
                                site&rdquo;. Review its changes before you deploy; a scan after the
                                deploy confirms the fixes.
                            </li>
                        </ol>
                        <Input.TextArea
                            aria-label="Skill file contents"
                            readOnly
                            rows={14}
                            value={data.skill}
                            className="font-mono"
                        />
                    </>
                )}
            </Modal>
        </>
    );
}

export default FixWithAgentButton;
