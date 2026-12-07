import * as React from 'react'
import {type PropsWithChildren} from 'react'
import {cn} from "@/lib/utils";

interface HeadbarProps {
    className?: string
    icon: React.ReactElement<{ className?: string }>
    iconClassName?: string
    title?: string
}

export default function PageHeadbar({
                                        className,
                                        icon,
                                        iconClassName,
                                        title,
                                        children,
                                    }: PropsWithChildren<HeadbarProps>) {
    return (
        <div className={cn("lg:flex lg:items-center lg:justify-between mb-2", className)}>
            <div className="min-w-0 flex-1">
                <h1 className="text-2xl sm:text-3xl lg:text-4xl text-primary capitalize font-bold py-2 pl-2 flex items-center">
                    {React.cloneElement(icon, {
                        className: cn('size-7 sm:size-8 lg:size-10 mr-2 shrink-0', iconClassName),
                    })}
                    {/* Wrapped so the ellipsis applies to the text; a flex container clips without one. */}
                    <span className="min-w-0 break-words sm:truncate">{title}</span>
                </h1>
            </div>
            {children && <div className="mt-2 flex flex-wrap gap-2 px-2 lg:mt-0 lg:ml-4 lg:px-0">{children}</div>}
        </div>
    )
}
