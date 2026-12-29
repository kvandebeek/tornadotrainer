import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('progress page agrees with the workplan on all stories, packets, points and totals',()=>{
  const read = path=>readFileSync(path,'utf8')
  const page=read('work-progress.html')
  const script=page.match(/<script>([\s\S]*?)<\/script>/)[1]
  const app={}
  const document={getElementById:id=>id==='app'?app:{}}
  const [plan,next]=JSON.parse(runInNewContext(script+'\nJSON.stringify([PLAN,NEXT])',{document},{timeout:1000}))
  const named=new Set()
  const unfinished=[]
  let done=0, points=0, stories=0, completed=0
  for (const epic of plan) {
    const file=readdirSync('workplan').find(f=>f.startsWith(String(epic.id).padStart(2,'0')+'-'))
    const text=read('workplan/'+file)
    const [header,...descriptions]=text.split(/^## /m)
    assert.equal(header.split('\n')[0],'# Epic '+epic.id+' — '+epic.title)
    assert.equal(epic.stories.length,descriptions.length)
    let epicPoints=0
    for (const [i,story] of epic.stories.entries()) {
      stories++
      assert.equal(story.id,'US-'+String(stories).padStart(2,'0'))
      const rows=Array.from(descriptions[i].matchAll(/^\| (US-\d+\.\d+) \| .+ \| (\d+) \|$/gm))
      assert.equal(story.packets.length,rows.length,story.id)
      let storyPoints=0
      for(const [j,[id,,size,state]] of story.packets.entries()) {
        assert.equal(id,rows[j][1])
        assert.equal(size,+rows[j][2],id)
        assert(!named.has(id))
        named.add(id)
        assert(['todo','doing','done'].includes(state),id)
        storyPoints+=size
        if(state==='done') done+=size
        else {
          unfinished.push(id)
          assert(next[id]?.trim(),id+' needs a next step')
          assert(app.innerHTML.includes('<small class="note">'+next[id].replaceAll('&','&amp;').replaceAll('<','&lt;')+'</small>'),id)
        }
      }
      if(story.packets.every(p=>p[3]==='done')) completed++
      const heading=story.id+' — '+story.title+' · '+storyPoints+' pt'+(storyPoints===1?'':'s')
      assert.equal(descriptions[i].split('\n')[0],heading)
      epicPoints+=storyPoints
    }
    assert.equal(+header.match(/(\d+) points/)[1],epicPoints)
    points+=epicPoints
  }
  assert.deepEqual(Object.keys(next).sort(),unfinished.sort())
  assert(read('workplan/README.md').includes('**'+stories+' stories, '+named.size+' packets** | **'+points+'**'))
  assert(app.innerHTML.includes(done+' of '+points+' points done · '+completed+' of '+stories+' stories'))
  for(const [,path] of page.matchAll(/href="([^"#]+)"/g)) if(!/^https?:/.test(path)) assert(existsSync(path),path)
})
