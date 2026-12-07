'use client';
import PageError from '@/components/PageError';
import PageHeading from '@/components/PageHeading';
import WebsitePreview from '@/components/WebsitePreview';
import { PageSize, pageSizeOptions } from '@/lib/browser';
import { PublicUser } from '@/lib/types/user';
import { LIFECYCLE_LABELS, Website as WebsiteType, WebsiteLifecycle } from '@/lib/types/website';
import { useWebsites } from '@/providers/Websites';
import {
    Button,
    Flex,
    Input,
    Pagination,
    Select,
    Table,
    TableColumnType,
    Tag,
    Tooltip,
    Typography,
} from 'antd';
import Content from '@/components/Content';
import { formatDate } from 'date-fns';
import Link from 'next/link';
import FixWithAgentButton from './components/FixWithAgentButton';
import CreateWebsite from './modals/createWebsite';
type Props = {
    user: PublicUser | null;
};

function Websites({ user }: Props) {
    const {
        websites,
        websitesTotal,
        setWebsitePage,
        WebsiteLimit,
        setWebsiteLimit,
        setWebsiteCategories,
        setWebsiteOrderBy,
        categories,
        WebsitePage,
        WebsiteSearch,
        WebsiteCategories,
        WebsiteOrderBy,
        isLoading,
        setWebsiteSearch,
        exportCSV,
        WebsiteLifecycle,
        setWebsiteLifecycle,
        WebsiteDepartments,
        setWebsiteDepartments,
        departments,
    } = useWebsites();

    // Who is responsible and what the site is for; site admins only, like the CSV export.
    const adminColumns: TableColumnType<WebsiteType>[] = [
        {
            title: 'Owner',
            dataIndex: 'admin',
            key: 'admin',
            render: (admin: string | null) =>
                admin || <span className="text-gray-400">Unassigned</span>,
        },
        {
            title: 'Description',
            dataIndex: 'description',
            key: 'description',
            width: 280,
            render: (description: string | null) =>
                description ? (
                    <Typography.Paragraph
                        style={{ marginBottom: 0 }}
                        ellipsis={{ rows: 2, expandable: 'collapsible' }}
                    >
                        {description}
                    </Typography.Paragraph>
                ) : (
                    <span className="text-gray-400">—</span>
                ),
        },
    ];

    const columns: TableColumnType<WebsiteType>[] = [
        {
            title: 'URL',
            dataIndex: 'url',
            key: 'url',
            render: (text: string, record: WebsiteType) => (
                <>
                    <WebsitePreview websiteId={record.id} url={text}>
                        <Link href={`/websites/${record.id}`}>{text}</Link>
                    </WebsitePreview>
                    {record.lifecycle_status && record.lifecycle_status !== 'live' && (
                        <Tag
                            className="ml-2"
                            color={record.lifecycle_status === 'retired' ? 'default' : 'orange'}
                        >
                            {LIFECYCLE_LABELS[record.lifecycle_status]}
                        </Tag>
                    )}
                    {record.past_sunset && (
                        <Tag className="ml-1" color="red">
                            Past sunset
                        </Tag>
                    )}
                </>
            ),
        },
        ...(user?.is_admin ? adminColumns : []),
        {
            title: 'Department',
            dataIndex: 'department',
            key: 'department',
            render: (department: string | null) =>
                department || <span className="text-gray-400">—</span>,
        },
        {
            title: 'Last Scanned',
            dataIndex: 'last_scanned',
            key: 'last_scanned',
            render: (date: string) => {
                if (!date) return 'Never';
                return formatDate(new Date(date), 'MMMM dd, yyyy');
            },
        },
        {
            // Rules, page by page: a website's page counts failing elements instead.
            title: 'Rule checks passed',
            dataIndex: 'passes',
            key: 'passes',
            render: (text: string, record: WebsiteType) => (
                <span>{record.report_counts.passes.total}</span>
            ),
        },
        {
            title: 'Rule failures',
            dataIndex: 'violations',
            key: 'violations',
            render: (text: string, record: WebsiteType) => (
                <span>{record.report_counts.violations.total}</span>
            ),
        },
        {
            title: 'Active',
            dataIndex: 'active',
            key: 'active',
            render: (active: boolean) => (active ? 'Yes' : 'No'),
        },
        {
            title: 'Categories',
            dataIndex: 'categories',
            key: 'categories',
            render: (categories: string[]) => (
                <span>
                    {categories.map((category) => (
                        <Tag key={category}>{category}</Tag>
                    ))}
                </span>
            ),
        },
    ];

    return (
        <>
            <PageHeading title="Websites" />
            <Content className="p-6">
                <Flex
                    className="mb-4"
                    justify="end"
                    align="flex-end"
                    gap="small"
                    style={{ minWidth: '300px', marginBottom: '16px' }}
                >
                    <Flex gap="middle" align="center" justify="end" wrap>
                        <CreateWebsite user={user} />
                        {user && <FixWithAgentButton />}
                        <Select
                            className="w-96"
                            placeholder="Filter by category"
                            value={WebsiteCategories}
                            onChange={(value) => setWebsiteCategories(value)}
                            allowClear
                            mode="multiple"
                        >
                            {categories?.map((category) => (
                                <Select.Option key={category} value={category}>
                                    {category}
                                </Select.Option>
                            ))}
                        </Select>
                        {user && (
                            <>
                                <Select<WebsiteLifecycle[]>
                                    className="w-56"
                                    mode="multiple"
                                    allowClear
                                    placeholder="Lifecycle"
                                    aria-label="Filter by lifecycle"
                                    value={WebsiteLifecycle}
                                    onChange={setWebsiteLifecycle}
                                    options={(
                                        Object.keys(LIFECYCLE_LABELS) as WebsiteLifecycle[]
                                    ).map((value) => ({ value, label: LIFECYCLE_LABELS[value] }))}
                                />
                                <Select<string[]>
                                    className="w-64"
                                    mode="multiple"
                                    allowClear
                                    placeholder="Department"
                                    aria-label="Filter by department"
                                    value={WebsiteDepartments}
                                    onChange={setWebsiteDepartments}
                                    options={(departments ?? []).map((name) => ({
                                        value: name,
                                        label: name,
                                    }))}
                                />
                            </>
                        )}
                        <Tooltip title="Sort By">
                            <Select
                                className="w-96"
                                placeholder="Order by"
                                onChange={(value) => {
                                    if (
                                        value === 'url' ||
                                        value === 'violations' ||
                                        value === 'last_scanned'
                                    ) {
                                        setWebsiteOrderBy(value);
                                    }
                                }}
                                value={WebsiteOrderBy}
                                size="middle"
                            >
                                <Select.Option value="url">URL</Select.Option>
                                <Select.Option value="violations">Violations</Select.Option>
                                <Select.Option value="last_scanned">Last Scanned</Select.Option>
                            </Select>
                        </Tooltip>

                        <Input.Search
                            className="w-96"
                            placeholder={
                                user?.is_admin ? 'Search by URL or owner' : 'Search websites'
                            }
                            key={WebsiteSearch}
                            defaultValue={WebsiteSearch}
                            onSearch={(value) => setWebsiteSearch(value)}
                            loading={isLoading}
                            allowClear
                            size="large"
                            aria-label={
                                user?.is_admin ? 'Search by URL or owner' : 'Search websites'
                            }
                        />
                        {user?.is_admin && (
                            <Tooltip title="Export Current Page as CSV">
                                <Button
                                    onClick={(e) => {
                                        e.preventDefault();
                                        exportCSV();
                                    }}
                                    size="middle"
                                    aria-label="Export websites as CSV"
                                    disabled={isLoading || (websites?.length || 0) === 0}
                                    type="primary"
                                >
                                    Export CSV
                                </Button>
                            </Tooltip>
                        )}
                    </Flex>
                </Flex>

                <div className="bg-white p-4 rounded-lg shadow">
                    <Table<WebsiteType>
                        rowKey="id"
                        columns={columns}
                        dataSource={websites || []}
                        loading={isLoading}
                        pagination={false}
                        bordered
                        size="middle"
                        className="bg-white rounded-lg"
                        locale={{
                            emptyText: (
                                <PageError
                                    status={'info'}
                                    title="No Websites Found"
                                    subTitle="It seems we couldn't find any websites."
                                />
                            ),
                        }}
                    />
                    <Flex style={{ padding: '16px 0' }} justify="center">
                        <Pagination
                            showSizeChanger
                            current={WebsitePage}
                            total={websitesTotal || 0}
                            onShowSizeChange={(current, pageSize) => {
                                setWebsiteLimit(pageSize as PageSize);
                            }}
                            pageSize={WebsiteLimit}
                            pageSizeOptions={pageSizeOptions}
                            onChange={(current) => setWebsitePage(current)}
                        />
                    </Flex>
                </div>
            </Content>
        </>
    );
}

export default Websites;
