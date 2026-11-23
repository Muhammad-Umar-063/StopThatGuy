/** Local graphics capability hint; never sent as gameplay authority. */
export const isSoftwareRenderer=(renderer:string)=>/swiftshader|llvmpipe|softpipe|software/i.test(renderer);
